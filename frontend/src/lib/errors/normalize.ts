import { ConnectError } from "@connectrpc/connect";
import { normalizeConnectErrorState } from "@/lib/errors/connect";
import type { AppErrorSource, AppUiErrorContext } from "@/lib/errors/context";
import type { AppUiError, BlockingErrorReason } from "@/lib/errors/types";
import { findUnexpectedResponse } from "@/lib/rpc/unexpected-response";
import {
  buildErrorPresentation,
  buildTechnicalDetails,
  classifyBlockingReason,
  isAppDatabaseUnavailableReason,
} from "./presentation";

const APP_UI_ERROR_CONTEXT = Symbol.for("querylane.app-ui-error-context");

const isRecord = (value: unknown): value is Record<PropertyKey, unknown> =>
  typeof value === "object" && value !== null;

const readAttachedContext = (error: unknown) => {
  if (!isRecord(error)) {
    return {} satisfies AppUiErrorContext;
  }

  const attached = error[APP_UI_ERROR_CONTEXT];

  return isRecord(attached) ? attached : {};
};

const attachAppUiErrorContext = (
  error: unknown,
  context: AppUiErrorContext
) => {
  if (!isRecord(error)) {
    return;
  }

  error[APP_UI_ERROR_CONTEXT] = {
    ...readAttachedContext(error),
    ...context,
  };
};

const isManualRetryableError = (source: AppErrorSource) =>
  !["mutation", "runtime", "unknown"].includes(source);

const normalizeAppUiError = (error: unknown, context?: AppUiErrorContext) => {
  const mergedContext = { ...readAttachedContext(error), ...context };
  const source = mergedContext.source ?? "unknown";
  const connectError = error instanceof ConnectError ? error : null;

  const rawMessage =
    connectError?.rawMessage ??
    (error instanceof Error && error.message.length > 0
      ? error.message
      : "Unknown error");

  const {
    code,
    codeLabel,
    details,
    domain,
    message,
    metadata,
    postgres,
    reason,
  } = normalizeConnectErrorState(connectError, rawMessage);

  const unexpectedResponse = findUnexpectedResponse(error);
  const blockingReason = classifyBlockingReason({ code, postgres, reason });

  const { retryGuidance, summary, title } = buildErrorPresentation({
    blockingReason,
    code,
    message,
    postgres,
    reason,
    unexpectedResponse,
  });

  const stack = error instanceof Error ? (error.stack ?? null) : null;

  const technicalDetails = buildTechnicalDetails({
    codeLabel,
    connectDomain: domain,
    connectReason: reason,
    context: mergedContext,
    details,
    message,
    metadata,
    postgres,
    source,
    stack,
    title,
    unexpectedResponse,
  });

  return {
    blockingReason,
    code,
    codeLabel,
    connectDomain: domain,
    connectReason: reason,
    context: mergedContext,
    details,
    manualRetryable: isManualRetryableError(source),
    message,
    metadata,
    originalError: error,
    postgres,
    rawMessage,
    retryGuidance,
    source,
    stack,
    summary,
    technicalDetails,
    title,
    unexpectedResponse,
  } satisfies AppUiError;
};

const isAppDatabaseUnavailableError = (error: unknown) => {
  if (error === null || error === undefined) {
    return false;
  }

  return isAppDatabaseUnavailableReason(
    normalizeAppUiError(error, {
      area: "query",
      source: "query",
      surface: "silent",
    }).connectReason
  );
};

const getBlockingRoutePath = (blockingReason: BlockingErrorReason | null) => {
  if (blockingReason === "setup_required") {
    return "/setup";
  }

  if (
    blockingReason === "permission_denied" ||
    blockingReason === "unauthenticated"
  ) {
    return "/access-denied";
  }

  return null;
};

export {
  attachAppUiErrorContext,
  getBlockingRoutePath,
  isAppDatabaseUnavailableError,
  isRecord,
  normalizeAppUiError,
};
