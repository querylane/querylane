import type { RootOptions } from "react-dom/client";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { reportAppUiError } from "@/lib/errors/reporting";
import { isNonEmptyString } from "@/lib/value-guards";

type ReactRootErrorLifecycle =
  "caught-error" | "recoverable-error" | "uncaught-error";

type ReactRootErrorInfo = Parameters<
  NonNullable<RootOptions["onCaughtError"]>
>[1];

interface ReactRootErrorReporterDependencies {
  normalizeAppUiError: typeof normalizeAppUiError;
  reportAppUiError: typeof reportAppUiError;
}

const defaultReactRootErrorReporterDependencies: ReactRootErrorReporterDependencies =
  {
    normalizeAppUiError,
    reportAppUiError,
  };

const getComponentStack = (errorInfo: {
  componentStack?: string | undefined;
}) => {
  const componentStack = errorInfo.componentStack?.trim();

  return isNonEmptyString(componentStack) && componentStack.length > 0
    ? componentStack
    : null;
};

const reportReactRootError = ({
  lifecycle,
  error,
  errorInfo,
  dependencies = defaultReactRootErrorReporterDependencies,
}: {
  lifecycle: ReactRootErrorLifecycle;
  error: unknown;
  errorInfo: { componentStack?: string | undefined };
  dependencies?: ReactRootErrorReporterDependencies;
}) => {
  const componentStack = getComponentStack(errorInfo);

  const appError = dependencies.normalizeAppUiError(error, {
    action: lifecycle,
    area: "react-root",
    componentStack,
    source: "runtime",
    surface: "silent",
  });

  dependencies.reportAppUiError(appError, {
    tags: {
      react_error_lifecycle: lifecycle,
      react_has_component_stack: isNonEmptyString(componentStack)
        ? "true"
        : "false",
    },
  });
};

const createReactRootErrorHandlers = (
  dependencies?: ReactRootErrorReporterDependencies
) => {
  const dependencyOptions = dependencies === undefined ? {} : { dependencies };

  return {
    onCaughtError(error: unknown, errorInfo: ReactRootErrorInfo) {
      reportReactRootError({
        lifecycle: "caught-error",
        error,
        errorInfo,
        ...dependencyOptions,
      });
    },
    onRecoverableError(error: unknown, errorInfo) {
      reportReactRootError({
        lifecycle: "recoverable-error",
        error,
        errorInfo,
        ...dependencyOptions,
      });
    },
    onUncaughtError(error: unknown, errorInfo) {
      reportReactRootError({
        lifecycle: "uncaught-error",
        error,
        errorInfo,
        ...dependencyOptions,
      });
    },
  } satisfies Pick<
    RootOptions,
    "onCaughtError" | "onRecoverableError" | "onUncaughtError"
  >;
};

export { createReactRootErrorHandlers, reportReactRootError };
