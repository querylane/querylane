import type { Interceptor } from "@connectrpc/connect";

const INSTANCE_RPC_CONCURRENCY_LIMIT = 4;

const INSTANCE_SCOPED_SERVICE_TYPE_NAMES: ReadonlySet<string> = new Set([
  "querylane.console.v1alpha1.DatabaseService",
  "querylane.console.v1alpha1.ExtensionService",
  "querylane.console.v1alpha1.RoleService",
  "querylane.console.v1alpha1.SQLService",
  "querylane.console.v1alpha1.SchemaService",
  "querylane.console.v1alpha1.TableDataService",
  "querylane.console.v1alpha1.TableService",
  "querylane.console.v1alpha1.ViewService",
]);

const INSTANCE_RESOURCE_NAME_PATTERN = /^instances\/[^/]+/u;

const extractInstanceScopeKey = (message: unknown) => {
  if (typeof message !== "object" || message === null) {
    return null;
  }

  const name = "name" in message ? message.name : undefined;
  const parent = "parent" in message ? message.parent : undefined;

  for (const value of [name, parent]) {
    if (typeof value !== "string") {
      continue;
    }

    const match = INSTANCE_RESOURCE_NAME_PATTERN.exec(value);

    if (match) {
      return match[0];
    }
  }

  return null;
};

interface KeyedRpcSemaphore {
  acquire: (key: string, signal?: AbortSignal) => Promise<() => void>;
}

const abortError = (reason: unknown) => {
  if (reason instanceof Error) {
    return reason;
  }

  const error = new Error(
    typeof reason === "string" ? reason : "Operation aborted",
    { cause: reason }
  );

  error.name = "AbortError";

  return error;
};

const createKeyedRpcSemaphore = (limit: number) => {
  const activeCounts = new Map<string, number>();
  const queues = new Map<string, Set<() => void>>();

  const occupySlot = (key: string) => {
    activeCounts.set(key, (activeCounts.get(key) ?? 0) + 1);
  };

  const removeWaiter = (
    key: string,
    queue: Set<() => void>,
    grant: () => void
  ) => {
    queue.delete(grant);

    if (queue.size === 0) {
      queues.delete(key);
    }
  };

  const dispatchNext = (key: string) => {
    const queue = queues.get(key);

    if (!queue) {
      return;
    }

    const grant = queue.values().next().value;

    if (grant) {
      removeWaiter(key, queue, grant);

      occupySlot(key);

      grant();
    }
  };

  const releaseSlot = (key: string) => {
    const count = activeCounts.get(key) ?? 0;

    if (count <= 1) {
      activeCounts.delete(key);
    } else {
      activeCounts.set(key, count - 1);
    }

    dispatchNext(key);
  };

  const acquire = async (key: string, signal?: AbortSignal) => {
    if (signal?.aborted === true) {
      throw abortError(signal.reason);
    }

    if ((activeCounts.get(key) ?? 0) < limit) {
      occupySlot(key);

      return () => {
        releaseSlot(key);
      };
    }

    const waiting = Promise.withResolvers<() => void>();
    const queue = queues.get(key) ?? new Set<() => void>();

    const grant = () => {
      signal?.removeEventListener("abort", onAbort);

      waiting.resolve(() => {
        releaseSlot(key);
      });
    };

    const onAbort = () => {
      removeWaiter(key, queue, grant);

      waiting.reject(abortError(signal?.reason));
    };

    queue.add(grant);

    queues.set(key, queue);

    signal?.addEventListener("abort", onAbort, { once: true });

    return await waiting.promise;
  };

  return { acquire } satisfies KeyedRpcSemaphore;
};

const createInstanceRpcConcurrencyInterceptor = () => {
  const semaphore = createKeyedRpcSemaphore(INSTANCE_RPC_CONCURRENCY_LIMIT);

  return ((next) => async (req) => {
    if (req.stream) {
      return await next(req);
    }

    if (!INSTANCE_SCOPED_SERVICE_TYPE_NAMES.has(req.service.typeName)) {
      return await next(req);
    }

    const key = extractInstanceScopeKey(req.message);

    if (key === null) {
      return await next(req);
    }

    const release = await semaphore.acquire(key, req.signal);

    try {
      return await next(req);
    } finally {
      release();
    }
  }) satisfies Interceptor;
};

export { createInstanceRpcConcurrencyInterceptor };
