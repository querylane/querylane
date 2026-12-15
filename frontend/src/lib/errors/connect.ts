import { fromBinary } from "@bufbuild/protobuf";
import type { ConnectError } from "@connectrpc/connect";
import { Code } from "@connectrpc/connect";
import type { AppUiErrorDetail, AppUiErrorPostgres } from "@/lib/errors/types";
import { isRecord } from "@/lib/errors/types";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  PostgreSqlErrorDetailSchema,
  PostgreSqlErrorKind,
  PostgreSqlErrorKindSchema,
  PostgreSqlErrorRetryGuidance,
  PostgreSqlErrorRetryGuidanceSchema,
} from "@/protogen/querylane/console/v1alpha1/errors_pb";

const REDACTED_METADATA_KEYS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
]);

const HTTP_CLIENT_CLOSED_REQUEST_PATTERN = /^HTTP 499\b/u;
const OPERATION_PATTERN = /^[0-9A-Za-z][0-9A-Za-z_.:-]{0,127}$/u;
const POSTGRES_DETAIL_TYPE = "querylane.console.v1alpha1.PostgreSqlErrorDetail";
const SQLSTATE_CLASS_PATTERN = /^[0-9A-Z]{2}$/u;
const SQLSTATE_PATTERN = /^[0-9A-Z]{5}$/u;
const SAFE_IDENTIFIER_PATTERN = /^[a-z][a-z0-9_]{0,79}$/u;

interface NormalizedConnectErrorState {
  code: Code | null;
  codeLabel: string | null;
  details: AppUiErrorDetail[];
  domain: string | null;
  message: string;
  metadata: Record<string, string[]>;
  postgres: AppUiErrorPostgres | null;
  reason: string | null;
}

const getCodeLabel = (code: Code | null) => {
  if (code === null) {
    return null;
  }

  const label = Code[code];

  return typeof label === "string" ? label : null;
};

const normalizeMetadata = (metadata: Headers) => {
  const entries = new Map<string, string[]>();

  for (const [key, value] of metadata.entries()) {
    const normalizedKey = key.toLowerCase();

    const normalizedValue = REDACTED_METADATA_KEYS.has(normalizedKey)
      ? "[REDACTED]"
      : value;

    entries.set(normalizedKey, [
      ...(entries.get(normalizedKey) ?? []),
      normalizedValue,
    ]);
  }

  return Object.fromEntries(entries.entries());
};

const normalizeSafeString = (
  value: unknown,
  pattern: RegExp,
  transform: (input: string) => string = (input) => input
) => {
  if (typeof value !== "string") {
    return null;
  }

  const normalizedValue = transform(value.trim());

  return pattern.test(normalizedValue) ? normalizedValue : null;
};

const normalizeServerFields = (value: unknown) => {
  if (!isRecord(value)) {
    return {} satisfies Record<string, string>;
  }

  return Object.fromEntries(
    Object.entries(value).flatMap(([key, fieldValue]) =>
      typeof fieldValue === "string" ? [[key, fieldValue]] : []
    )
  );
};

const isPostgreSqlErrorKind = (value: unknown): value is PostgreSqlErrorKind =>
  typeof value === "number" &&
  Object.hasOwn(PostgreSqlErrorKindSchema.value, value);

const isPostgreSqlErrorRetryGuidance = (
  value: unknown
): value is PostgreSqlErrorRetryGuidance =>
  typeof value === "number" &&
  Object.hasOwn(PostgreSqlErrorRetryGuidanceSchema.value, value);

const normalizePostgresRecord = (
  record: Record<string, unknown>,
  typedDetail: boolean
) => {
  const {
    sqlstate: state,
    sqlstateClass: stateClass,
    sqlstate_class: legacyStateClass,
    conditionName: rawCondition,
    condition_name: legacyCondition,
    operation: rawOperation,
    kind: rawKind,
    retryGuidance: retry,
    retry_guidance: legacyRetry,
    serverFields: fields,
    server_fields: legacyFields,
  } = record;

  const sqlstate = normalizeSafeString(state, SQLSTATE_PATTERN, (input) =>
    input.toUpperCase()
  );

  const sqlstateClass =
    normalizeSafeString(
      stateClass ?? legacyStateClass,
      SQLSTATE_CLASS_PATTERN,
      (input) => input.toUpperCase()
    ) ?? (isNonEmptyString(sqlstate) ? sqlstate.slice(0, 2) : null);

  const conditionName = normalizeSafeString(
    rawCondition ?? legacyCondition,
    SAFE_IDENTIFIER_PATTERN
  );

  const operation = normalizeSafeString(rawOperation, OPERATION_PATTERN);

  if (
    !(
      typedDetail ||
      isNonEmptyString(sqlstate) ||
      isNonEmptyString(sqlstateClass) ||
      isNonEmptyString(conditionName)
    )
  ) {
    return null;
  }

  const rawRetryGuidance = retry ?? legacyRetry;

  return {
    conditionName,
    kind: isPostgreSqlErrorKind(rawKind)
      ? rawKind
      : PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_UNSPECIFIED,
    operation,
    retryGuidance: isPostgreSqlErrorRetryGuidance(rawRetryGuidance)
      ? rawRetryGuidance
      : PostgreSqlErrorRetryGuidance.POSTGRESQL_ERROR_RETRY_GUIDANCE_UNSPECIFIED,
    serverFields: normalizeServerFields(fields ?? legacyFields),
    sqlstate,
    sqlstateClass,
  } satisfies AppUiErrorPostgres | null;
};

const mergePostgres = (
  primary: AppUiErrorPostgres | null,
  fallback: AppUiErrorPostgres | null
) => {
  if (!primary) {
    return fallback;
  }

  if (!fallback) {
    return primary;
  }

  return {
    conditionName: primary.conditionName ?? fallback.conditionName,
    kind: primary.kind,
    operation: primary.operation ?? fallback.operation,
    retryGuidance: primary.retryGuidance,
    serverFields: primary.serverFields,
    sqlstate: primary.sqlstate ?? fallback.sqlstate,
    sqlstateClass: primary.sqlstateClass ?? fallback.sqlstateClass,
  } satisfies AppUiErrorPostgres | null;
};

const decodePostgresBinary = (value: Uint8Array) => {
  if (value.length === 0) {
    return null;
  }

  try {
    return normalizePostgresRecord(
      fromBinary(PostgreSqlErrorDetailSchema, value),
      true
    );
  } catch {
    return null;
  }
};

const extractPostgresDetail = (input: {
  debug?: unknown;
  type: string;
  value?: Uint8Array | undefined;
}) => {
  if (input.type === POSTGRES_DETAIL_TYPE) {
    return mergePostgres(
      input.value ? decodePostgresBinary(input.value) : null,
      isRecord(input.debug) ? normalizePostgresRecord(input.debug, true) : null
    );
  }

  if (input.type === "google.rpc.ErrorInfo" && isRecord(input.debug)) {
    const { metadata } = input.debug;

    return isRecord(metadata) ? normalizePostgresRecord(metadata, false) : null;
  }

  return null;
};

const summarizePostgres = (postgres: AppUiErrorPostgres) => {
  if (
    isNonEmptyString(postgres.sqlstate) &&
    typeof postgres.conditionName === "string" &&
    postgres.conditionName.length > 0
  ) {
    return `SQLSTATE ${postgres.sqlstate} ${postgres.conditionName}`;
  }

  if (isNonEmptyString(postgres.sqlstate)) {
    return `SQLSTATE ${postgres.sqlstate}`;
  }

  if (isNonEmptyString(postgres.conditionName)) {
    return `PostgreSQL ${postgres.conditionName}`;
  }

  return "PostgreSQL error detail available";
};

const summarizeDetail = (
  type: string,
  debug: unknown,
  postgres: AppUiErrorPostgres | null
) => {
  if (postgres) {
    return summarizePostgres(postgres);
  }

  if (type === "google.rpc.ErrorInfo" && isRecord(debug)) {
    const { reason } = debug;

    return typeof reason === "string" ? reason : "Structured detail available";
  }

  return debug === undefined
    ? "Binary detail available"
    : "Structured detail available";
};

const normalizeDetail = (detail: ConnectError["details"][number]) => {
  if ("desc" in detail) {
    const postgres =
      detail.desc.typeName === POSTGRES_DETAIL_TYPE && isRecord(detail.value)
        ? normalizePostgresRecord(detail.value, true)
        : null;

    return {
      debug: detail.value,
      postgres: postgres ?? undefined,
      summary: postgres
        ? summarizePostgres(postgres)
        : "Outgoing detail attached locally",
      type: detail.desc.typeName,
    } satisfies AppUiErrorDetail;
  }

  const postgres = extractPostgresDetail(detail);

  return {
    debug: detail.debug,
    postgres: postgres ?? undefined,
    summary: summarizeDetail(detail.type, detail.debug, postgres),
    type: detail.type,
  } satisfies AppUiErrorDetail;
};

const normalizeDetails = (connectError: ConnectError) =>
  connectError.details.map(normalizeDetail);

const extractErrorInfo = (details: AppUiErrorDetail[]) => {
  for (const detail of details) {
    if (detail.type !== "google.rpc.ErrorInfo" || !isRecord(detail.debug)) {
      continue;
    }

    const { domain, reason } = detail.debug;

    return {
      domain: typeof domain === "string" ? domain : null,
      reason: typeof reason === "string" ? reason : null,
    };
  }

  return { domain: null, reason: null };
};

const extractPostgres = (details: AppUiErrorDetail[]) => {
  const typedDetail = details.find(
    (detail) => detail.type === POSTGRES_DETAIL_TYPE
  );

  if (typedDetail) {
    const errorInfo = details.find(
      (detail) => detail.type === "google.rpc.ErrorInfo"
    )?.postgres;

    const typed = typedDetail.postgres ?? {
      conditionName: null,
      kind: PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_UNSPECIFIED,
      operation: null,
      retryGuidance:
        PostgreSqlErrorRetryGuidance.POSTGRESQL_ERROR_RETRY_GUIDANCE_UNSPECIFIED,
      serverFields: {},
      sqlstate: null,
      sqlstateClass: null,
    };

    return mergePostgres(typed, errorInfo ?? null);
  }

  return (
    details.find((detail) => detail.postgres !== undefined)?.postgres ?? null
  );
};

const normalizeConnectErrorState = (
  connectError: ConnectError | null,
  rawMessage: string
) => {
  if (connectError === null) {
    return {
      code: null,
      codeLabel: null,
      details: [],
      domain: null,
      message: rawMessage.length > 0 ? rawMessage : "Unknown error",
      metadata: {},
      postgres: null,
      reason: null,
    } satisfies NormalizedConnectErrorState;
  }

  const details = normalizeDetails(connectError);

  const code = HTTP_CLIENT_CLOSED_REQUEST_PATTERN.test(rawMessage)
    ? Code.Canceled
    : connectError.code;

  const { domain, reason } = extractErrorInfo(details);

  return {
    code,
    codeLabel: getCodeLabel(code),
    details,
    domain,
    message: rawMessage.length > 0 ? rawMessage : "Unknown error",
    metadata: normalizeMetadata(connectError.metadata),
    postgres: extractPostgres(details),
    reason,
  } satisfies NormalizedConnectErrorState;
};

export { normalizeConnectErrorState };
