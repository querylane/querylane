import { observeTask } from "@/lib/background-task";
import { logger } from "@/lib/diagnostics";
import { errorMessageOf } from "@/lib/errors/message";

interface NavigationErrorContext {
  area: string;
}

type NavigationResult = Promise<unknown> | undefined;

const isNavigationCancellationError = (error: unknown) => {
  if (
    typeof DOMException !== "undefined" &&
    error instanceof DOMException &&
    error.name === "AbortError"
  ) {
    return true;
  }

  if (!(error instanceof Error)) {
    return false;
  }

  const normalizedErrorText = `${error.name} ${error.message}`.toLowerCase();

  return ["abort", "cancel", "supersed"].some((term) =>
    normalizedErrorText.includes(term)
  );
};

const DEFAULT_CONTEXT: NavigationErrorContext = { area: "navigation" };

const handleNavigationError = (
  error: unknown,
  context: NavigationErrorContext = DEFAULT_CONTEXT
) => {
  const payload = {
    area: context.area,
    errorMessage: errorMessageOf(error),
  };

  if (isNavigationCancellationError(error)) {
    logger.debug("Navigation promise rejected", payload);

    return;
  }

  logger.warn("Navigation promise rejected", payload);
};

const handleNavigationResult = (
  result: NavigationResult,
  context: NavigationErrorContext = DEFAULT_CONTEXT
) => {
  observeTask(result, (navigationError: unknown) => {
    handleNavigationError(navigationError, context);
  });
};

export {
  handleNavigationError,
  handleNavigationResult,
  isNavigationCancellationError,
};
