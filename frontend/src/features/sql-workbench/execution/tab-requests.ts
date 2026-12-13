interface TabRequest {
  isCurrent: () => boolean;
  signal: AbortSignal;
}

export function createTabRequests() {
  const active = new Map<string, AbortController>();

  function cancel(key: string) {
    active.get(key)?.abort();
  }

  function discard(key: string) {
    const pending = active.get(key);

    active.delete(key);

    pending?.abort();
  }

  function dispose() {
    for (const key of active.keys()) {
      discard(key);
    }
  }

  async function replace<T>(
    key: string,
    task: (request: TabRequest) => Promise<T>
  ) {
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
  }

  return { cancel, discard, dispose, replace };
}
