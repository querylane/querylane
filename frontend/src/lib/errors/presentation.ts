import { Code } from "@connectrpc/connect";
import type { AppErrorSource, AppUiErrorContext } from "@/lib/errors/context";
import type {
  AppUiError,
  AppUiErrorPostgres,
  BlockingErrorReason,
} from "@/lib/errors/types";
import type { UnexpectedResponseInfo } from "@/lib/rpc/unexpected-response";
import { describeUnexpectedResponse } from "@/lib/rpc/unexpected-response";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  PostgreSqlErrorKind,
  PostgreSqlErrorRetryGuidance,
} from "@/protogen/querylane/console/v1alpha1/errors_pb";

const BROWSER_TRANSPORT_FAILURE_MESSAGES = new Set([
  "Failed to fetch",
  "Load failed",
  "NetworkError when attempting to fetch resource.",
]);

const POSTGRES_TITLES = {
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_UNSPECIFIED]: "PostgreSQL error",
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_INVALID_ARGUMENT]:
    "PostgreSQL request rejected",
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_FAILED_PRECONDITION]:
    "PostgreSQL precondition failed",
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_NOT_FOUND]:
    "PostgreSQL resource not found",
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_ALREADY_EXISTS]:
    "PostgreSQL resource already exists",
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_PERMISSION_DENIED]:
    "PostgreSQL permission denied",
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_UNAUTHENTICATED]:
    "PostgreSQL authentication failed",
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_ABORTED]:
    "PostgreSQL transaction conflict",
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_TIMEOUT]:
    "PostgreSQL query timed out",
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_UNAVAILABLE]:
    "PostgreSQL unavailable",
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_RESOURCE_EXHAUSTED]:
    "PostgreSQL resource limit reached",
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_UNIMPLEMENTED]:
    "PostgreSQL feature not supported",
  [PostgreSqlErrorKind.POSTGRESQL_ERROR_KIND_INTERNAL]:
    "PostgreSQL internal error",
} satisfies Record<PostgreSqlErrorKind, string>;

const POSTGRES_RETRY_GUIDANCE = {
  [PostgreSqlErrorRetryGuidance.POSTGRESQL_ERROR_RETRY_GUIDANCE_UNSPECIFIED]:
    null,
  [PostgreSqlErrorRetryGuidance.POSTGRESQL_ERROR_RETRY_GUIDANCE_AFTER_CORRECTION]:
    "Correct the issue before retrying.",
  [PostgreSqlErrorRetryGuidance.POSTGRESQL_ERROR_RETRY_GUIDANCE_IMMEDIATELY]:
    "Retry the request.",
  [PostgreSqlErrorRetryGuidance.POSTGRESQL_ERROR_RETRY_GUIDANCE_LATER]:
    "Retry later.",
} satisfies Record<PostgreSqlErrorRetryGuidance, string | null>;

const BLOCKING_TITLES = {
  permission_denied: "Access denied",
  setup_required: "Setup required",
  unauthenticated: "Authentication required",
} satisfies Record<BlockingErrorReason, string>;

const CONNECT_CODE_TITLES: Partial<Record<Code, string>> = {
  [Code.DeadlineExceeded]: "Request timed out",
  [Code.Internal]: "Unexpected error",
  [Code.InvalidArgument]: "Request rejected",
  [Code.NotFound]: "Resource not found",
  [Code.Unavailable]: "Can't reach the server",
  [Code.Unknown]: "Unexpected error",
};

function isAppDatabaseUnavailableReason(reason: string | null) {
  return (
    reason === "APP_DATABASE_UNAVAILABLE" ||
    reason === "ERROR_REASON_APP_DATABASE_UNAVAILABLE"
  );
}

function isLiveQueryLimitReason(reason: string | null) {
  return (
    reason === "LIVE_QUERY_LIMIT_EXCEEDED" ||
    reason === "ERROR_REASON_LIVE_QUERY_LIMIT_EXCEEDED"
  );
}

function isInstanceUnavailableReason(reason: string | null) {
  return (
    reason === "INSTANCE_UNAVAILABLE" ||
    reason === "ERROR_REASON_INSTANCE_UNAVAILABLE"
  );
}

function classifyBlockingReason({
  code,
  postgres,
  reason,
}: {
  code: Code | null;
  postgres: AppUiErrorPostgres | null;
  reason: string | null;
}) {
  if (
    reason === "APP_DATABASE_NOT_CONFIGURED" ||
    reason === "ERROR_REASON_APP_DATABASE_NOT_CONFIGURED"
  ) {
    return "setup_required";
  }

  if (
    postgres === null &&
    (reason === "UNAUTHENTICATED" ||
      reason === "ERROR_REASON_UNAUTHENTICATED" ||
      code === Code.Unauthenticated)
  ) {
    return "unauthenticated";
  }

  if (
    postgres === null &&
    (reason === "PERMISSION_DENIED" ||
      reason === "ERROR_REASON_PERMISSION_DENIED" ||
      code === Code.PermissionDenied)
  ) {
    return "permission_denied";
  }

  return null;
}

function buildTitle({
  blockingReason,
  code,
  postgres,
  reason,
}: {
  blockingReason: BlockingErrorReason | null;
  code: Code | null;
  postgres: AppUiErrorPostgres | null;
  reason: string | null;
}) {
  if (blockingReason) {
    return BLOCKING_TITLES[blockingReason];
  }

  if (isAppDatabaseUnavailableReason(reason)) {
    return "Meta database unavailable";
  }

  if (isLiveQueryLimitReason(reason)) {
    return "Query limit reached";
  }

  if (isInstanceUnavailableReason(reason)) {
    return "PostgreSQL instance unavailable";
  }

  if (postgres) {
    return POSTGRES_TITLES[postgres.kind] ?? "PostgreSQL error";
  }

  return (
    (code === null ? undefined : CONNECT_CODE_TITLES[code]) ?? "Request failed"
  );
}

function buildRetryGuidance({
  code,
  postgres,
  reason,
}: {
  code: Code | null;
  postgres: AppUiErrorPostgres | null;
  reason: string | null;
}) {
  if (isAppDatabaseUnavailableReason(reason)) {
    return "Retry after the meta database is available.";
  }

  if (isLiveQueryLimitReason(reason)) {
    return "Another query or export is using the available capacity. Try again when it finishes.";
  }

  if (isInstanceUnavailableReason(reason)) {
    return "Check that PostgreSQL is running and that the host and port are reachable, then retry.";
  }

  if (postgres) {
    return POSTGRES_RETRY_GUIDANCE[postgres.retryGuidance] ?? null;
  }

  if (code === Code.DeadlineExceeded || code === Code.Unavailable) {
    return "Check that the Querylane server is running and that your network or proxy can reach it, then retry.";
  }

  return null;
}

function buildSummary({
  message,
  postgres,
  reason,
}: {
  message: string;
  postgres: AppUiErrorPostgres | null;
  reason: string | null;
}) {
  if (isInstanceUnavailableReason(reason)) {
    return "Querylane couldn't connect to this PostgreSQL instance.";
  }

  if (!postgres) {
    return message;
  }

  const condition = postgres.conditionName;

  if (
    isNonEmptyString(condition) &&
    typeof postgres.operation === "string" &&
    postgres.operation.length > 0
  ) {
    return `PostgreSQL ${condition} during ${postgres.operation}`;
  }

  if (isNonEmptyString(condition)) {
    return `PostgreSQL ${condition}`;
  }

  return "PostgreSQL error";
}

function buildTechnicalDetails(error: {
  codeLabel: string | null;
  connectDomain: string | null;
  connectReason: string | null;
  context: AppUiErrorContext;
  details: AppUiError["details"];
  message: string;
  metadata: Record<string, string[]>;
  postgres: AppUiErrorPostgres | null;
  source: AppErrorSource;
  stack: string | null;
  title: string;
  unexpectedResponse: UnexpectedResponseInfo | null;
}) {
  return JSON.stringify(
    {
      code: error.codeLabel,
      connect: {
        domain: error.connectDomain,
        reason: error.connectReason,
      },
      context: error.context,
      details: error.details,
      message: error.message,
      metadata: error.metadata,
      postgres: error.postgres,
      source: error.source,
      stack: error.stack,
      title: error.title,
      unexpectedResponse: error.unexpectedResponse,
    },
    null,
    2
  );
}

function buildErrorPresentation({
  blockingReason,
  code,
  message,
  postgres,
  reason,
  unexpectedResponse,
}: {
  blockingReason: BlockingErrorReason | null;
  code: Code | null;
  message: string;
  postgres: AppUiErrorPostgres | null;
  reason: string | null;
  unexpectedResponse: UnexpectedResponseInfo | null;
}) {
  if (unexpectedResponse) {
    return describeUnexpectedResponse(unexpectedResponse);
  }

  if (
    postgres === null &&
    reason === null &&
    ((code === Code.Unknown &&
      BROWSER_TRANSPORT_FAILURE_MESSAGES.has(message)) ||
      code === Code.DeadlineExceeded ||
      code === Code.Unavailable)
  ) {
    return {
      retryGuidance:
        "Check that the Querylane server is running and that your network or proxy can reach it, then retry.",
      summary: "Querylane did not respond.",
      title: "Cannot reach Querylane",
    } satisfies {
      retryGuidance: string | null;
      summary: string;
      title: string;
    };
  }

  return {
    retryGuidance: buildRetryGuidance({ code, postgres, reason }),
    summary: buildSummary({ message, postgres, reason }),
    title: buildTitle({ blockingReason, code, postgres, reason }),
  } satisfies { retryGuidance: string | null; summary: string; title: string };
}

export {
  buildErrorPresentation,
  buildTechnicalDetails,
  classifyBlockingReason,
  isAppDatabaseUnavailableReason,
};
