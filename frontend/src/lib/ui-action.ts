import { toast } from "@ui-sdk/react/toast";
import { observeTask } from "@/lib/background-task";
import { captureException } from "@/lib/diagnostics";
import { normalizeAppUiError } from "@/lib/errors/normalize";

const reportActionError = (error: unknown) => {
  const uiError = normalizeAppUiError(error, {
    area: "ui-action",
    surface: "toast",
  });

  toast.error(uiError.title, { description: uiError.summary });

  captureException(error);
};

/** Adapt async UI callbacks without discarding failures or exposing raw errors. */
const handleAsyncAction = <Args extends unknown[]>(
  action: (...args: Args) => Promise<unknown> | undefined
) =>
  ((...args) => {
    try {
      const result = action(...args);

      if (result !== undefined) {
        observeTask(result, reportActionError);
      }
    } catch (error) {
      reportActionError(error);
    }
  }) satisfies (...args: Args) => void;

const runPendingAction = async (
  setPending: (pending: boolean) => void,
  action: () => Promise<void>
) => {
  setPending(true);

  try {
    await action();
  } finally {
    setPending(false);
  }
};

export { handleAsyncAction, runPendingAction };
