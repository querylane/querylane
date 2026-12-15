interface TabRequest {
  isCurrent: () => boolean;
  signal: AbortSignal;
}

export const createTabRequests = () => {
  const active = new Map<string, AbortController>();

  const cancel = (key: string) => {
    active.get(key)?.abort();
  };

  const discard = (key: string) => {
    const pending = active.get(key);

    active.delete(key);

    pending?.abort();
  };

  const dispose = () => {
    for (const key of active.keys()) {
      discard(key);
    }
  };

  const replace = async <T>(
    key: string,
    task: (request: TabRequest) => Promise<T>
  ) => {
    discard(key);

    const controller = new AbortController();
    const isCurrent = () => active.get(key) === controller;

    active.set(key, controller);

    try {
      return await task({ isCurrent, signal: controller.signal });
    } finally {
      if (isCurrent()) {
        active.delete(key);
      }
    }
  };

  return { cancel, discard, dispose, replace };
};
