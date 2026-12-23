import { ConnectError } from "@connectrpc/connect";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  BadRequestSchema,
  DebugInfoSchema,
  ErrorInfoSchema,
  HelpSchema,
  LocalizedMessageSchema,
  PreconditionFailureSchema,
  QuotaFailureSchema,
  RequestInfoSchema,
  ResourceInfoSchema,
  RetryInfoSchema,
} from "@/protogen/google/rpc/error_details_pb";
import { grpcCodeLabel } from "./format-error.js";

const NANOSECONDS_PER_SECOND = 1_000_000_000;

interface HelpLink {
  description: string;
  url: string;
}

interface PreconditionViolation {
  description: string;
  subject: string;
  type: string;
}

interface QuotaViolation {
  description: string;
  subject: string;
}

interface ConnectErrorContext {
  code?: string;
  debug?: { detail?: string; stackEntries?: string[] };
  domain?: string;
  helpLinks: HelpLink[];
  message?: string;
  messageLocale?: string;
  metadata?: Record<string, string>;
  preconditionViolations: PreconditionViolation[];
  quotaViolations: QuotaViolation[];
  reason?: string;
  requestId?: string;
  resource?: {
    name?: string | undefined;
    type?: string | undefined;
    description?: string | undefined;
  };
  retryAfterSeconds?: number;
  unmappedDetails: string[];
}

const MAPPED_DETAIL_TYPES: ReadonlySet<string> = new Set([
  BadRequestSchema.typeName,
  DebugInfoSchema.typeName,
  ErrorInfoSchema.typeName,
  HelpSchema.typeName,
  LocalizedMessageSchema.typeName,
  PreconditionFailureSchema.typeName,
  QuotaFailureSchema.typeName,
  RequestInfoSchema.typeName,
  ResourceInfoSchema.typeName,
  RetryInfoSchema.typeName,
]);

const connectDetailTypeName = (detail: ConnectError["details"][number]) => {
  if ("desc" in detail) {
    return detail.desc.typeName;
  }

  return detail.type || undefined;
};

const applyLocalizedDetails = (
  error: ConnectError,
  context: ConnectErrorContext
) => {
  for (const localized of error.findDetails(LocalizedMessageSchema)) {
    if (!localized.message) {
      continue;
    }

    context.message = localized.message;

    if (localized.locale) {
      context.messageLocale = localized.locale;
    }
  }
};

const appendHelpLinks = (error: ConnectError, context: ConnectErrorContext) => {
  for (const help of error.findDetails(HelpSchema)) {
    for (const link of help.links) {
      if (link.url) {
        context.helpLinks.push({
          description: link.description || link.url,
          url: link.url,
        });
      }
    }
  }
};

const applyErrorInfo = (error: ConnectError, context: ConnectErrorContext) => {
  for (const info of error.findDetails(ErrorInfoSchema)) {
    if (info.reason) {
      context.reason = info.reason;
    }

    if (info.domain) {
      context.domain = info.domain;
    }

    applyErrorMetadata(info.metadata, context);
  }
};

const applyErrorMetadata = (
  metadata: Record<string, string> & {
    request_id?: string;
    requestId?: string;
  },
  context: ConnectErrorContext
) => {
  const metaKeys = Object.keys(metadata);

  if (metaKeys.length > 0) {
    context.metadata = { ...metadata };

    const { request_id: snakeCaseRequestId, requestId } = metadata;
    const metaReq = snakeCaseRequestId ?? requestId;

    if (
      isNonEmptyString(metaReq) &&
      !(context.requestId !== undefined && context.requestId !== "")
    ) {
      context.requestId = metaReq;
    }
  }
};

const applyRequestMetadata = (
  error: ConnectError,
  context: ConnectErrorContext
) => {
  for (const req of error.findDetails(RequestInfoSchema)) {
    if (req.requestId) {
      context.requestId = req.requestId;
    }
  }

  for (const retry of error.findDetails(RetryInfoSchema)) {
    if (!retry.retryDelay) {
      continue;
    }

    const { nanos, seconds: retrySeconds } = retry.retryDelay;
    const seconds = Number(retrySeconds);

    context.retryAfterSeconds = seconds + nanos / NANOSECONDS_PER_SECOND;
  }

  for (const dbg of error.findDetails(DebugInfoSchema)) {
    context.debug = { detail: dbg.detail, stackEntries: dbg.stackEntries };
  }
};

const appendViolationDetails = (
  error: ConnectError,
  context: ConnectErrorContext
) => {
  for (const pre of error.findDetails(PreconditionFailureSchema)) {
    for (const v of pre.violations) {
      context.preconditionViolations.push({
        description: v.description,
        subject: v.subject,
        type: v.type,
      });
    }
  }

  for (const quota of error.findDetails(QuotaFailureSchema)) {
    for (const v of quota.violations) {
      context.quotaViolations.push({
        description: v.description,
        subject: v.subject,
      });
    }
  }
};

const applyResourceDetails = (
  error: ConnectError,
  context: ConnectErrorContext
) => {
  for (const resource of error.findDetails(ResourceInfoSchema)) {
    context.resource = {
      description: resource.description || undefined,
      name: resource.resourceName || undefined,
      type: resource.resourceType || undefined,
    };
  }
};

const extractConnectErrorContext = (error: unknown) => {
  const context: ConnectErrorContext = {
    helpLinks: [],
    preconditionViolations: [],
    quotaViolations: [],
    unmappedDetails: [],
  };

  if (!(error instanceof ConnectError)) {
    return context;
  }

  context.code = grpcCodeLabel(error.code);

  if (error.rawMessage) {
    context.message = error.rawMessage;
  }

  context.unmappedDetails = [
    ...new Set(
      error.details.flatMap((detail) => {
        const typeName = connectDetailTypeName(detail);

        return typeName !== undefined &&
          typeName !== "" &&
          !MAPPED_DETAIL_TYPES.has(typeName)
          ? [typeName]
          : [];
      })
    ),
  ];

  try {
    applyLocalizedDetails(error, context);

    appendHelpLinks(error, context);

    applyErrorInfo(error, context);

    applyRequestMetadata(error, context);

    appendViolationDetails(error, context);

    applyResourceDetails(error, context);
  } catch {
    return context;
  }

  return context;
};

export {
  type ConnectErrorContext,
  extractConnectErrorContext,
  type HelpLink,
  type PreconditionViolation,
  type QuotaViolation,
};
