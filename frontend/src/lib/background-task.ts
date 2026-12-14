/** Attach error handling immediately, even when the caller cannot return a promise. */
function observeTask(
  task: PromiseLike<unknown> | undefined,
  onError: (error: unknown) => void
) {
  async function settle() {
    try {
      await task;
    } catch (error) {
      onError(error);
    }
  }

  return { finished: settle() };
}

export { observeTask };
