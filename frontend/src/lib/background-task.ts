/** Attach error handling immediately, even when the caller cannot return a promise. */
const observeTask = (
  task: PromiseLike<unknown> | undefined,
  onError: (error: unknown) => void
) => {
  const settle = async () => {
    try {
      await task;
    } catch (error) {
      onError(error);
    }
  };

  return { finished: settle() };
};

export { observeTask };
