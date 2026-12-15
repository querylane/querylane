import { logger } from "@/lib/diagnostics";
import { errorMessageOf } from "@/lib/errors/message";

interface QueryActionErrorContext {
  action: "load-more" | "refresh" | "retry";
  area: string;
}

const handleQueryActionError = (
  error: unknown,
  context: QueryActionErrorContext
) => {
  logger.warn("Query action failed", {
    action: context.action,
    area: context.area,
    errorMessage: errorMessageOf(error),
  });
};

async function runQueryAction<T>(
  task: Promise<T>,
  context: QueryActionErrorContext
) {
  try {
    return await task;
  } catch (error) {
    handleQueryActionError(error, context);
    return undefined;
  }
}

export { handleQueryActionError, runQueryAction };
