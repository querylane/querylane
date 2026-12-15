import { Code } from "@connectrpc/connect";
import { toast } from "@ui-sdk/react/toast";
import { captureException, logger } from "@/lib/diagnostics";
import { buildGitHubBugReportUrl } from "@/lib/errors/bug-report";
import type { AppUiError, AppUiErrorPostgres } from "@/lib/errors/types";
import { isRecord } from "./normalize";

const APP_UI_ERROR_REPORTED = Symbol.for("querylane.app-ui-error-reported");

const APP_UI_ERROR_SURFACED = Symbol.for("querylane.app-ui-error-surfaced");

const UNEXPECTED_RESPONSE_TOAST_ID = "unexpected-server-response";

const isExpectedAppUiError = (error: AppUiError) => {
  const { originalError, code, blockingReason } = error;

  if (code === Code.Canceled || blockingReason === "setup_required") {
    return true;
  }

  const { name } = isRecord(originalError) ? originalError : {};

  return name === "AbortError";
};

const shouldReportAppUiError = (error: AppUiError, expected: boolean) => {
  if (!isRecord(error.originalError)) {
    return !(expected || isExpectedAppUiError(error));
  }

  if (expected || isExpectedAppUiError(error)) {
    error.originalError[APP_UI_ERROR_REPORTED] = true;
    error.originalError[APP_UI_ERROR_SURFACED] = true;

    return false;
  }

  if (error.originalError[APP_UI_ERROR_REPORTED] === true) {
    return false;
  }

  error.originalError[APP_UI_ERROR_REPORTED] = true;

  return true;
};

const shouldSurfaceAppUiError = (error: AppUiError, expected: boolean) => {
  if (
    error.context.surface !== "toast" ||
    expected ||
    isExpectedAppUiError(error)
  ) {
    return false;
  }

  if (!isRecord(error.originalError)) {
    return true;
  }

  if (error.originalError[APP_UI_ERROR_SURFACED] === true) {
    return false;
  }

  error.originalError[APP_UI_ERROR_SURFACED] = true;

  return true;
};

const buildSafePostgresContext = (postgres: AppUiErrorPostgres | null) => {
  if (!postgres) {
    return null;
  }

  return {
    conditionName: postgres.conditionName,
    kind: postgres.kind,
    operation: postgres.operation,
    retryGuidance: postgres.retryGuidance,
    sqlstate: postgres.sqlstate,
    sqlstateClass: postgres.sqlstateClass,
  };
};

const reportCaptureTarget = (error: AppUiError) => {
  if (error.postgres) {
    return new Error(error.title);
  }

  return error.originalError instanceof Error
    ? error.originalError
    : new Error(error.message);
};

const reportMessage = (error: AppUiError) =>
  error.postgres ? error.title : error.message;

const buildReportTags = (
  error: AppUiError,
  extraTags: Record<string, string> | undefined
) =>
  ({
    area: error.context.area ?? error.source,
    blocking_reason: error.blockingReason ?? "none",
    connect_code: error.codeLabel ?? "none",
    connect_reason: error.connectReason ?? "none",
    postgres_sqlstate: error.postgres?.sqlstate ?? "none",
    postgres_sqlstate_class: error.postgres?.sqlstateClass ?? "none",
    source: error.source,
    unexpected_response_kind: error.unexpectedResponse?.kind ?? "none",
    ...extraTags,
  }) satisfies Record<string, string>;

const buildToastOptions = (error: AppUiError) => {
  const options = {
    action: {
      label: "Report bug",
      onAction: () => {
        if (typeof globalThis !== "undefined") {
          globalThis.open(
            buildGitHubBugReportUrl(error),
            "_blank",
            "noopener,noreferrer"
          );
        }
      },
    },
    description: error.summary,
  };

  if (error.unexpectedResponse) {
    return { ...options, id: UNEXPECTED_RESPONSE_TOAST_ID } satisfies {
      action: { label: string; onAction: () => void };
      description: string;
      id?: string;
    };
  }

  return options;
};

const reportAppUiError = (
  error: AppUiError,
  context?: {
    expected?: boolean | undefined;
    tags?: Record<string, string> | undefined;
  }
) => {
  const expected = context?.expected ?? false;
  const shouldReport = shouldReportAppUiError(error, expected);
  const shouldSurface = shouldSurfaceAppUiError(error, expected);

  if (shouldReport) {
    const safePostgresContext = buildSafePostgresContext(error.postgres);
    const captureTarget = reportCaptureTarget(error);

    captureException(captureTarget, {
      extras: {
        app_ui_error_details_count: error.details.length,
        app_ui_error_postgres: safePostgresContext,
      },
      tags: buildReportTags(error, context?.tags),
    });

    logger.error(reportMessage(error), {
      code: error.codeLabel,
      postgres: safePostgresContext,
      reason: error.connectReason,
      source: error.source,
      title: error.title,
    });
  }

  if (shouldSurface) {
    toast.error(error.title, buildToastOptions(error));
  }
};

export { reportAppUiError };
