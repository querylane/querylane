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

const runQueryAction = async <Result>(
  action: () => Promise<Result> | undefined,
  context: QueryActionErrorContext
) => {
  let result: Result | undefined;

  try {
    result = await action();
  } catch (error) {
    handleQueryActionError(error, context);
  }

  return result;
};

export { runQueryAction };
