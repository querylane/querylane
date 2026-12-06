import { create } from "@bufbuild/protobuf";
import { Code, ConnectError, type Transport } from "@connectrpc/connect";
import { afterEach, describe, expect, rs, test } from "@rstest/core";
import { act, cleanup, render, renderHook } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { useSqlExecution } from "@/features/sql-workbench/use-sql-execution";
import * as actualTransport from "@/lib/transport" with {
  rstest: "importActual",
};
import {
  type ExecuteQueryResponse,
  ExecuteQueryResponseSchema,
  SQLService,
} from "@/protogen/querylane/console/v1alpha1/sql_pb";
import { rejectedStream, streamOf } from "@/test/async-stream";
import { createTestRouterTransport } from "@/test/router-transport";

const sqlTransport = rs.hoisted((): { current: Transport | undefined } => ({
  current: undefined as Transport | undefined,
}));

function requireSqlTransport() {
  if (!sqlTransport.current) {
    throw new Error("Set sqlTransport.current before running a statement.");
  }
  return sqlTransport.current;
}

// useSqlExecution pins longRunningTransport instead of reading the provider
// transport, so route that one transport to the fixture service.
rs.mock("@/lib/transport", () => {
  const longRunningTransport: Transport = {
    stream: (...args) => requireSqlTransport().stream(...args),
    unary: (...args) => requireSqlTransport().unary(...args),
  };
  return { ...actualTransport, longRunningTransport };
});

const TAB_ID = "tab-1";
const OTHER_TAB_ID = "tab-2";
const ROW = { values: [] };

interface RenderScope {
  databaseId: string;
  instanceId: string;
}

function ExecutionHost({
  onHook,
  onSettled,
}: {
  onHook: (hook: ReturnType<typeof useSqlExecution>) => void;
  onSettled: Parameters<typeof useSqlExecution>[0]["onSettled"];
}) {
  const hook = useSqlExecution({
    databaseId: "app",
    instanceId: "local",
    onSettled,
  });
  useLayoutEffect(() => {
    onHook(hook);
  }, [hook, onHook]);
  return null;
}

function LayoutTeardownProbe({ onCleanup }: { onCleanup: () => void }) {
  useLayoutEffect(() => onCleanup, [onCleanup]);
  return null;
}

const DEFAULT_SCOPE: RenderScope = { databaseId: "app", instanceId: "local" };

function renderExecution(initialScope: RenderScope = DEFAULT_SCOPE) {
  const onSettled = rs.fn();
  const { rerender, result, unmount } = renderHook(
    ({ databaseId, instanceId }: RenderScope) =>
      useSqlExecution({ databaseId, instanceId, onSettled }),
    { initialProps: initialScope }
  );
  return { onSettled, rerender, result, unmount };
}

function heldExplain() {
  return {
    response: Promise.withResolvers<{ plan: string }>(),
    started: Promise.withResolvers<AbortSignal>(),
  };
}

function heldExecution() {
  return {
    response: Promise.withResolvers<ExecuteQueryResponse[]>(),
    started: Promise.withResolvers<AbortSignal>(),
  };
}

interface DeferredStream {
  firstBatchYielded: PromiseWithResolvers<void>;
  nextBatch: PromiseWithResolvers<ExecuteQueryResponse[]>;
  started: PromiseWithResolvers<AbortSignal>;
  tailConsumed: boolean;
}

function createDeferredStream(): DeferredStream {
  return {
    firstBatchYielded: Promise.withResolvers<void>(),
    nextBatch: Promise.withResolvers<ExecuteQueryResponse[]>(),
    started: Promise.withResolvers<AbortSignal>(),
    tailConsumed: false,
  };
}

function installWorkbenchTransport({
  executions = {},
  explains = {},
}: {
  executions?: Record<string, ReturnType<typeof heldExecution>> | undefined;
  explains?: Record<string, ReturnType<typeof heldExplain>> | undefined;
}) {
  sqlTransport.current = createTestRouterTransport((router) => {
    router.service(SQLService, {
      async *executeQuery(request, context) {
        const pending = executions[request.statement];
        if (!pending) {
          throw new Error(`Unexpected Execute: ${request.statement}`);
        }
        pending.started.resolve(context.signal);
        yield* await pending.response.promise;
      },
      explainQuery(request, context) {
        const pending = explains[request.statement];
        if (!pending) {
          throw new Error(`Unexpected Explain: ${request.statement}`);
        }
        pending.started.resolve(context.signal);
        return pending.response.promise;
      },
    });
  });
}

function installExecutions(
  requests: Record<string, ReturnType<typeof heldExecution>>
) {
  installWorkbenchTransport({ executions: requests });
}

function installExplains(
  requests: Record<string, ReturnType<typeof heldExplain>>
) {
  installWorkbenchTransport({ explains: requests });
}

function settleExplain(
  pending: ReturnType<typeof heldExplain>,
  outcome: "cancelled" | "error" | "success"
) {
  if (outcome === "success") {
    pending.response.resolve({ plan: "old plan" });
  } else {
    pending.response.reject(
      new ConnectError(
        "old request settled",
        outcome === "cancelled" ? Code.Canceled : Code.Internal
      )
    );
  }
}

function settleExecution(
  pending: ReturnType<typeof heldExecution>,
  outcome: "cancelled" | "error" | "success"
) {
  if (outcome === "success") {
    pending.response.resolve([
      create(ExecuteQueryResponseSchema, {
        result: { case: "rowBatch", value: { rows: [ROW] } },
      }),
      create(ExecuteQueryResponseSchema, {
        result: {
          case: "stats",
          value: { notices: ["stale notice"], rowCount: 1n },
        },
      }),
    ]);
  } else {
    pending.response.reject(
      new ConnectError(
        "old stream settled",
        outcome === "cancelled" ? Code.Canceled : Code.Internal
      )
    );
  }
}

afterEach(() => {
  cleanup();
  sqlTransport.current = undefined;
});

describe("useSqlExecution", () => {
  test("reports the server's row count when the stream settles", async () => {
    sqlTransport.current = createTestRouterTransport((router) => {
      router.service(SQLService, {
        executeQuery() {
          return streamOf(
            create(ExecuteQueryResponseSchema, {
              result: { case: "rowBatch", value: { rows: [ROW, ROW] } },
            }),
            create(ExecuteQueryResponseSchema, {
              result: {
                case: "stats",
                value: { commandTag: "SELECT 2", rowCount: 2n },
              },
            })
          );
        },
      });
    });
    const { onSettled, result } = renderExecution();

    let status: string | undefined;
    await act(async () => {
      status = await result.current.run(TAB_ID, "select 1", { rowLimit: 100 });
    });

    expect(status).toBe("success");
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSettled.mock.calls[0]?.[0]).toMatchObject({
      rowCount: 2,
      statement: "select 1",
      status: "ok",
    });
    expect(result.current.executions[TAB_ID]).toMatchObject({
      rowLimit: 100,
      status: "success",
    });
    expect(result.current.executions[TAB_ID]?.rows).toHaveLength(2);
  });

  test("counts streamed rows when the stream ends without stats", async () => {
    sqlTransport.current = createTestRouterTransport((router) => {
      router.service(SQLService, {
        executeQuery() {
          return streamOf(
            create(ExecuteQueryResponseSchema, {
              result: { case: "rowBatch", value: { rows: [ROW, ROW, ROW] } },
            })
          );
        },
      });
    });
    const { onSettled, result } = renderExecution();

    await act(async () => {
      await result.current.run(TAB_ID, "select 1", { rowLimit: 100 });
    });

    expect(onSettled.mock.calls[0]?.[0]).toMatchObject({ rowCount: 3 });
  });

  test("settles a failed statement as an error without a row count", async () => {
    sqlTransport.current = createTestRouterTransport((router) => {
      router.service(SQLService, {
        // Fails before the first message, like a statement that does not parse.
        executeQuery() {
          return rejectedStream(
            new ConnectError(
              'relation "nope" does not exist',
              Code.InvalidArgument
            )
          );
        },
      });
    });
    const { onSettled, result } = renderExecution();

    let status: string | undefined;
    await act(async () => {
      status = await result.current.run(TAB_ID, "select * from nope", {
        rowLimit: 100,
      });
    });

    expect(status).toBe("error");
    expect(onSettled.mock.calls[0]?.[0]).toMatchObject({
      rowCount: undefined,
      status: "error",
    });
    expect(result.current.executions[TAB_ID]?.status).toBe("error");
    expect(result.current.executions[TAB_ID]?.error).toBeDefined();
  });
});

describe("useSqlExecution Execute ownership", () => {
  test.each(["cancelled", "error", "success"] as const)(
    "keeps a replacement Execute running and cancellable after late %s",
    async (outcome) => {
      const first = heldExecution();
      const second = heldExecution();
      installExecutions({ "select 1": first, "select 2": second });
      const { onSettled, result } = renderExecution();
      let a: Promise<unknown> | undefined;
      let b: Promise<unknown> | undefined;
      try {
        await act(async () => {
          a = result.current.run(TAB_ID, "select 1", { rowLimit: 100 });
          await first.started.promise;
        });
        await act(async () => {
          b = result.current.run(TAB_ID, "select 2", { rowLimit: 100 });
          await second.started.promise;
        });
        const firstSignal = await first.started.promise;
        expect(firstSignal.aborted).toBe(true);
        await act(async () => {
          settleExecution(first, outcome);
          expect(await a).toBe("cancelled");
        });
        expect(onSettled).not.toHaveBeenCalled();
        expect(result.current.executions[TAB_ID]).toMatchObject({
          notices: [],
          rows: [],
          statement: "select 2",
          status: "running",
        });
        expect(result.current.executions[TAB_ID]?.error).toBeUndefined();
        const secondSignal = await second.started.promise;
        expect(secondSignal.aborted).toBe(false);
        await act(async () => {
          result.current.cancel(TAB_ID);
          expect(secondSignal.aborted).toBe(true);
          second.response.reject(
            new ConnectError("cancelled B", Code.Canceled)
          );
          expect(await b).toBe("cancelled");
        });
        expect(result.current.executions[TAB_ID]).toMatchObject({
          statement: "select 2",
          status: "cancelled",
        });
        expect(onSettled).toHaveBeenCalledTimes(1);
        expect(onSettled.mock.calls[0]?.[0]).toMatchObject({
          statement: "select 2",
          status: "cancelled",
        });
      } finally {
        await act(async () => {
          first.response.resolve([]);
          second.response.resolve([]);
          await Promise.all([a, b]);
        });
      }
    }
  );

  test.each(["cancelled", "error", "success"] as const)(
    "retains completed replacement Execute rows and notices after late %s",
    async (outcome) => {
      const first = heldExecution();
      const second = heldExecution();
      installExecutions({ "select 1": first, "select 2": second });
      const { onSettled, result } = renderExecution();
      let a: Promise<unknown> | undefined;
      try {
        await act(async () => {
          a = result.current.run(TAB_ID, "select 1", { rowLimit: 100 });
          await first.started.promise;
        });
        await act(async () => {
          const b = result.current.run(TAB_ID, "select 2", { rowLimit: 100 });
          await second.started.promise;
          second.response.resolve([
            create(ExecuteQueryResponseSchema, {
              result: { case: "rowBatch", value: { rows: [ROW, ROW] } },
            }),
            create(ExecuteQueryResponseSchema, {
              result: {
                case: "stats",
                value: { notices: ["latest notice"], rowCount: 2n },
              },
            }),
          ]);
          expect(await b).toBe("success");
        });
        await act(async () => {
          settleExecution(first, outcome);
          expect(await a).toBe("cancelled");
        });
        expect(result.current.executions[TAB_ID]).toMatchObject({
          error: undefined,
          notices: ["latest notice"],
          rows: [ROW, ROW],
          statement: "select 2",
          status: "success",
        });
        expect(onSettled).toHaveBeenCalledTimes(1);
        expect(onSettled.mock.calls[0]?.[0]).toMatchObject({
          rowCount: 2,
          statement: "select 2",
          status: "ok",
        });
      } finally {
        await act(async () => {
          first.response.resolve([]);
          await a;
        });
      }
    }
  );

  test("ignores late stream batches from a superseded Execute and stops iterating", async () => {
    const first = createDeferredStream();
    const second = heldExecution();
    sqlTransport.current = createTestRouterTransport((router) => {
      router.service(SQLService, {
        async *executeQuery(request, context) {
          if (request.statement === "select 1") {
            first.started.resolve(context.signal);
            yield create(ExecuteQueryResponseSchema, {
              result: { case: "rowBatch", value: { rows: [ROW] } },
            });
            first.firstBatchYielded.resolve();
            const remaining = await first.nextBatch.promise;
            for (const batch of remaining) {
              yield batch;
              first.tailConsumed = true;
            }
            return;
          }
          second.started.resolve(context.signal);
          yield* await second.response.promise;
        },
      });
    });
    const { onSettled, result } = renderExecution();
    let a: Promise<unknown> | undefined;
    let b: Promise<unknown> | undefined;
    try {
      await act(async () => {
        a = result.current.run(TAB_ID, "select 1", { rowLimit: 100 });
        await first.firstBatchYielded.promise;
      });
      expect(result.current.executions[TAB_ID]?.rows).toHaveLength(1);
      await act(async () => {
        b = result.current.run(TAB_ID, "select 2", { rowLimit: 100 });
        await second.started.promise;
      });
      await act(async () => {
        first.nextBatch.resolve([
          create(ExecuteQueryResponseSchema, {
            result: { case: "rowBatch", value: { rows: [ROW, ROW, ROW] } },
          }),
          create(ExecuteQueryResponseSchema, {
            result: { case: "rowBatch", value: { rows: [ROW] } },
          }),
        ]);
        expect(await a).toBe("cancelled");
      });
      expect(first.tailConsumed).toBe(false);
      expect(result.current.executions[TAB_ID]).toMatchObject({
        rows: [],
        statement: "select 2",
        status: "running",
      });
      expect(onSettled).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        first.nextBatch.resolve([]);
        second.response.resolve([]);
        await Promise.all([a, b]);
      });
    }
  });

  test("settles cancelled Execute as cancelled even if transport resolves anyway", async () => {
    const started = Promise.withResolvers<AbortSignal>();
    const release = Promise.withResolvers<ExecuteQueryResponse[]>();
    const inner = createTestRouterTransport((router) => {
      router.service(SQLService, {
        async *executeQuery() {
          yield* await release.promise;
        },
      });
    });
    sqlTransport.current = {
      // Capture the caller's AbortSignal without forwarding it to simulate an
      // uncooperative transport that resolves a batch despite client abort.
      stream(method, requestSignal, ...rest) {
        if (!requestSignal) {
          throw new Error("Expected an AbortSignal on Execute stream.");
        }
        started.resolve(requestSignal);
        return inner.stream(method, undefined, ...rest);
      },
      unary: (...args) => inner.unary(...args),
    };
    const { onSettled, result } = renderExecution();
    let request: Promise<unknown> | undefined;
    await act(async () => {
      request = result.current.run(TAB_ID, "select 1", { rowLimit: 100 });
      await started.promise;
    });
    const signal = await started.promise;
    act(() => {
      result.current.cancel(TAB_ID);
    });
    expect(signal.aborted).toBe(true);
    await act(async () => {
      release.resolve([
        create(ExecuteQueryResponseSchema, {
          result: { case: "rowBatch", value: { rows: [ROW] } },
        }),
      ]);
      expect(await request).toBe("cancelled");
    });
    expect(result.current.executions[TAB_ID]).toMatchObject({
      rows: [],
      statement: "select 1",
      status: "cancelled",
    });
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSettled.mock.calls[0]?.[0]).toMatchObject({
      rowCount: undefined,
      statement: "select 1",
      status: "cancelled",
    });
  });

  test("records one cancelled history entry and discards late state when clearing a running tab", async () => {
    const pending = heldExecution();
    installExecutions({ "select 1": pending });
    const { onSettled, result } = renderExecution();
    let request: Promise<unknown> | undefined;
    await act(async () => {
      request = result.current.run(TAB_ID, "select 1", { rowLimit: 100 });
      await pending.started.promise;
    });
    act(() => {
      result.current.clear(TAB_ID);
    });
    const signal = await pending.started.promise;
    expect(signal.aborted).toBe(true);
    expect(result.current.executions[TAB_ID]).toBeUndefined();
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSettled.mock.calls[0]?.[0]).toMatchObject({
      statement: "select 1",
      status: "cancelled",
    });
    await act(async () => {
      settleExecution(pending, "success");
      expect(await request).toBe("cancelled");
    });
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(result.current.executions[TAB_ID]).toBeUndefined();
  });

  test("does not emit a duplicate cancelled history entry when clearing an already finished tab", async () => {
    const first = heldExecution();
    installExecutions({ "select 1": first });
    const { onSettled, result } = renderExecution();
    let request: Promise<unknown> | undefined;
    await act(async () => {
      request = result.current.run(TAB_ID, "select 1", { rowLimit: 100 });
      await first.started.promise;
      settleExecution(first, "success");
      expect(await request).toBe("success");
    });
    expect(onSettled).toHaveBeenCalledTimes(1);
    act(() => {
      result.current.clear(TAB_ID);
    });
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(result.current.executions[TAB_ID]).toBeUndefined();
  });
});

describe("useSqlExecution teardown and cancellation history", () => {
  test("records cancelled history exactly once when Cancel is followed by Close before settlement", async () => {
    const first = heldExecution();
    installExecutions({ "select 1": first });
    const { onSettled, result } = renderExecution();
    let runPromise: Promise<unknown> | undefined;
    await act(async () => {
      runPromise = result.current.run(TAB_ID, "select 1", { rowLimit: 100 });
      await first.started.promise;
    });

    act(() => {
      result.current.cancel(TAB_ID);
      result.current.clear(TAB_ID);
    });
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSettled).toHaveBeenCalledWith(
      expect.objectContaining({
        statement: "select 1",
        status: "cancelled",
      })
    );

    await act(async () => {
      settleExecution(first, "cancelled");
      await runPromise;
    });
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(result.current.executions[TAB_ID]).toBeUndefined();
  });

  test("revokes ownership during layout cleanup on unmount so Run All cannot advance and history is recorded", async () => {
    const first = heldExecution();
    const second = heldExecution();
    installExecutions({ "select 1": first, "select 2": second });
    const onSettled = rs.fn();
    let executionRef: ReturnType<typeof useSqlExecution> | undefined;
    let activeSignal: AbortSignal | undefined;
    let abortedDuringLayoutCleanup = false;
    const captureHook = (hook: ReturnType<typeof useSqlExecution>) => {
      executionRef = hook;
    };
    const recordLayoutCleanup = () => {
      abortedDuringLayoutCleanup = activeSignal?.aborted ?? false;
    };

    const { unmount } = render(
      <>
        <ExecutionHost onHook={captureHook} onSettled={onSettled} />
        <LayoutTeardownProbe onCleanup={recordLayoutCleanup} />
      </>
    );

    let secondStarted = false;
    let runAllDone: Promise<void> | undefined;
    await act(async () => {
      const hook = executionRef;
      if (!hook) {
        throw new Error("Expected useSqlExecution hook instance");
      }
      runAllDone = (async () => {
        const firstStatus = await hook.run(TAB_ID, "select 1", {
          rowLimit: 100,
        });
        if (firstStatus !== "success") {
          return;
        }
        secondStarted = true;
        await hook.run(TAB_ID, "select 2", { rowLimit: 100 });
      })();
      activeSignal = await first.started.promise;
    });

    unmount();
    expect(abortedDuringLayoutCleanup).toBe(true);
    settleExecution(first, "success");
    await runAllDone;

    expect(secondStarted).toBe(false);
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSettled).toHaveBeenCalledWith(
      expect.objectContaining({
        statement: "select 1",
        status: "cancelled",
      })
    );
  });
});

describe("useSqlExecution Explain", () => {
  test.each(["cancelled", "error", "success"] as const)(
    "keeps replacement Explain running and cancellable after late %s",
    async (outcome) => {
      const first = heldExplain();
      const second = heldExplain();
      installExplains({ "select 1": first, "select 2": second });
      const { result } = renderExecution();
      let a: Promise<void> | undefined;
      let b: Promise<void> | undefined;
      await act(async () => {
        a = result.current.explain(TAB_ID, "select 1", { analyze: true });
        await first.started.promise;
      });
      await act(async () => {
        b = result.current.explain(TAB_ID, "select 2", { analyze: false });
        await second.started.promise;
      });
      const firstSignal = await first.started.promise;
      expect(firstSignal.aborted).toBe(true);
      await act(async () => {
        settleExplain(first, outcome);
        await a;
      });
      expect(result.current.explains[TAB_ID]).toMatchObject({
        analyze: false,
        statement: "select 2",
        status: "running",
      });
      const signal = await second.started.promise;
      expect(signal.aborted).toBe(false);
      await act(async () => {
        result.current.cancelExplain(TAB_ID);
        expect(signal.aborted).toBe(true);
        second.response.reject(new ConnectError("cancelled B", Code.Canceled));
        await b;
      });
      expect(result.current.explains[TAB_ID]).toMatchObject({
        statement: "select 2",
        status: "cancelled",
      });
    }
  );

  test.each(["cancelled", "error", "success"] as const)(
    "does not resurrect a cleared Explain after late %s",
    async (outcome) => {
      const pending = heldExplain();
      installExplains({ "select 1": pending });
      const { result } = renderExecution();
      let request: Promise<void> | undefined;
      await act(async () => {
        request = result.current.explain(TAB_ID, "select 1", {
          analyze: false,
        });
        await pending.started.promise;
      });
      act(() => {
        result.current.clear(TAB_ID);
      });
      const signal = await pending.started.promise;
      expect(signal.aborted).toBe(true);
      expect(result.current.explains[TAB_ID]).toBeUndefined();
      await act(async () => {
        settleExplain(pending, outcome);
        await request;
      });
      expect(result.current.explains[TAB_ID]).toBeUndefined();
    }
  );

  test.each(["cancelled", "error", "success"] as const)(
    "preserves completed replacement Explain after late %s",
    async (outcome) => {
      const first = heldExplain();
      const second = heldExplain();
      installExplains({ "select 1": first, "select 2": second });
      const { result } = renderExecution();
      let a: Promise<void> | undefined;
      await act(async () => {
        a = result.current.explain(TAB_ID, "select 1", { analyze: true });
        await first.started.promise;
      });
      // Keep start, response, controller cleanup and React's queued updates
      // inside one act: valid success must survive controller release.
      await act(async () => {
        const b = result.current.explain(TAB_ID, "select 2", {
          analyze: false,
        });
        await second.started.promise;
        second.response.resolve({ plan: "replacement plan" });
        await b;
      });
      expect(result.current.explains[TAB_ID]).toMatchObject({
        rawPlan: "replacement plan",
        statement: "select 2",
        status: "success",
      });
      await act(async () => {
        settleExplain(first, outcome);
        await a;
      });
      expect(result.current.explains[TAB_ID]).toMatchObject({
        rawPlan: "replacement plan",
        statement: "select 2",
        status: "success",
      });
    }
  );

  test("settles cancelled Explain as cancelled even if transport resolves anyway", async () => {
    const pending = heldExplain();
    installExplains({ "select 1": pending });
    const { result } = renderExecution();
    let request: Promise<void> | undefined;
    await act(async () => {
      request = result.current.explain(TAB_ID, "select 1", { analyze: false });
      await pending.started.promise;
    });
    const signal = await pending.started.promise;
    act(() => {
      result.current.cancelExplain(TAB_ID);
    });
    expect(signal.aborted).toBe(true);
    await act(async () => {
      pending.response.resolve({ plan: "late plan after cancel" });
      await request;
    });
    expect(result.current.explains[TAB_ID]).toMatchObject({
      statement: "select 1",
      status: "cancelled",
    });
    expect(result.current.explains[TAB_ID]?.rawPlan).toBeUndefined();
  });

  test("keeps Explain cancellation independent between tabs", async () => {
    const first = heldExplain();
    const second = heldExplain();
    installExplains({ "select 1": first, "select 2": second });
    const { result } = renderExecution();
    let a: Promise<void> | undefined;
    let b: Promise<void> | undefined;
    await act(async () => {
      a = result.current.explain(TAB_ID, "select 1", { analyze: false });
      b = result.current.explain(OTHER_TAB_ID, "select 2", { analyze: false });
      await Promise.all([first.started.promise, second.started.promise]);
    });
    const [firstSignal, secondSignal] = await Promise.all([
      first.started.promise,
      second.started.promise,
    ]);
    act(() => {
      result.current.cancelExplain(TAB_ID);
    });
    expect(firstSignal.aborted).toBe(true);
    expect(secondSignal.aborted).toBe(false);
    await act(async () => {
      settleExplain(first, "cancelled");
      second.response.resolve({ plan: "other tab plan" });
      await Promise.all([a, b]);
    });
    expect(result.current.explains[TAB_ID]?.status).toBe("cancelled");
    expect(result.current.explains[OTHER_TAB_ID]).toMatchObject({
      rawPlan: "other tab plan",
      statement: "select 2",
      status: "success",
    });
  });

  test("retains a current Explain error", async () => {
    const pending = heldExplain();
    installExplains({ "select 1": pending });
    const { result } = renderExecution();
    await act(async () => {
      const request = result.current.explain(TAB_ID, "select 1", {
        analyze: false,
      });
      await pending.started.promise;
      settleExplain(pending, "error");
      await request;
    });
    expect(result.current.explains[TAB_ID]?.status).toBe("error");
    expect(result.current.explains[TAB_ID]?.error).toBeDefined();
  });

  test("aborts pending Explain on unmount", async () => {
    const pending = heldExplain();
    installExplains({ "select 1": pending });
    const { result, unmount } = renderExecution();
    let request: Promise<void> | undefined;
    await act(async () => {
      request = result.current.explain(TAB_ID, "select 1", { analyze: false });
      await pending.started.promise;
    });
    const signal = await pending.started.promise;
    unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => {
      settleExplain(pending, "success");
      await request;
    });
  });
});

describe("useSqlExecution cross-lane and scope isolation", () => {
  test("keeps Execute and Explain ownership and cancellation independent on the same tab", async () => {
    const runningExecute = heldExecution();
    const runningExplain = heldExplain();
    installWorkbenchTransport({
      executions: { "select 1": runningExecute },
      explains: { "select 1": runningExplain },
    });
    const { onSettled, result } = renderExecution();
    let execPromise: Promise<unknown> | undefined;
    let explainPromise: Promise<void> | undefined;
    try {
      await act(async () => {
        explainPromise = result.current.explain(TAB_ID, "select 1", {
          analyze: true,
        });
        await runningExplain.started.promise;
        execPromise = result.current.run(TAB_ID, "select 1", { rowLimit: 100 });
        await runningExecute.started.promise;
      });
      const [execSignal, explainSignal] = await Promise.all([
        runningExecute.started.promise,
        runningExplain.started.promise,
      ]);
      expect(execSignal.aborted).toBe(false);
      expect(explainSignal.aborted).toBe(false);
      await act(async () => {
        result.current.cancelExplain(TAB_ID);
        expect(explainSignal.aborted).toBe(true);
        expect(execSignal.aborted).toBe(false);
        settleExplain(runningExplain, "cancelled");
        await explainPromise;
      });
      expect(result.current.explains[TAB_ID]?.status).toBe("cancelled");
      expect(result.current.executions[TAB_ID]?.status).toBe("running");
      await act(async () => {
        runningExecute.response.resolve([
          create(ExecuteQueryResponseSchema, {
            result: { case: "rowBatch", value: { rows: [ROW, ROW] } },
          }),
        ]);
        expect(await execPromise).toBe("success");
      });
      expect(result.current.executions[TAB_ID]).toMatchObject({
        rows: [ROW, ROW],
        status: "success",
      });
      expect(onSettled).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        runningExecute.response.resolve([]);
        runningExplain.response.resolve({ plan: "" });
        await Promise.all([execPromise, explainPromise]);
      });
    }
  });

  test("keeps Explain running when concurrent Execute is cancelled on the same tab", async () => {
    const runningExecute = heldExecution();
    const runningExplain = heldExplain();
    installWorkbenchTransport({
      executions: { "select 1": runningExecute },
      explains: { "select 1": runningExplain },
    });
    const { result } = renderExecution();
    let execPromise: Promise<unknown> | undefined;
    let explainPromise: Promise<void> | undefined;
    try {
      await act(async () => {
        execPromise = result.current.run(TAB_ID, "select 1", { rowLimit: 100 });
        await runningExecute.started.promise;
        explainPromise = result.current.explain(TAB_ID, "select 1", {
          analyze: false,
        });
        await runningExplain.started.promise;
      });
      const [execSignal, explainSignal] = await Promise.all([
        runningExecute.started.promise,
        runningExplain.started.promise,
      ]);
      await act(async () => {
        result.current.cancel(TAB_ID);
        expect(execSignal.aborted).toBe(true);
        expect(explainSignal.aborted).toBe(false);
        settleExecution(runningExecute, "cancelled");
        expect(await execPromise).toBe("cancelled");
      });
      expect(result.current.executions[TAB_ID]?.status).toBe("cancelled");
      expect(result.current.explains[TAB_ID]?.status).toBe("running");
      await act(async () => {
        runningExplain.response.resolve({ plan: "still active plan" });
        await explainPromise;
      });
      expect(result.current.explains[TAB_ID]).toMatchObject({
        rawPlan: "still active plan",
        status: "success",
      });
    } finally {
      await act(async () => {
        runningExecute.response.resolve([]);
        runningExplain.response.resolve({ plan: "" });
        await Promise.all([execPromise, explainPromise]);
      });
    }
  });

  test("revokes in-flight requests and resets visible state when database scope changes", async () => {
    const oldExecute = heldExecution();
    const oldExplain = heldExplain();
    const newExecute = heldExecution();
    installWorkbenchTransport({
      executions: { "select 1": oldExecute, "select 2": newExecute },
      explains: { "select 1": oldExplain },
    });
    const { onSettled, rerender, result } = renderExecution({
      databaseId: "db-a",
      instanceId: "local",
    });
    let oldExecPromise: Promise<unknown> | undefined;
    let oldExplainPromise: Promise<void> | undefined;
    let newExecPromise: Promise<unknown> | undefined;
    try {
      await act(async () => {
        oldExecPromise = result.current.run(TAB_ID, "select 1", {
          rowLimit: 100,
        });
        oldExplainPromise = result.current.explain(TAB_ID, "select 1", {
          analyze: false,
        });
        await Promise.all([
          oldExecute.started.promise,
          oldExplain.started.promise,
        ]);
      });
      const [oldExecSignal, oldExplainSignal] = await Promise.all([
        oldExecute.started.promise,
        oldExplain.started.promise,
      ]);
      rerender({ databaseId: "db-b", instanceId: "local" });
      expect(oldExecSignal.aborted).toBe(true);
      expect(oldExplainSignal.aborted).toBe(true);
      expect(result.current.executions[TAB_ID]).toBeUndefined();
      expect(result.current.explains[TAB_ID]).toBeUndefined();
      await act(async () => {
        newExecPromise = result.current.run(TAB_ID, "select 2", {
          rowLimit: 100,
        });
        await newExecute.started.promise;
      });
      await act(async () => {
        settleExecution(oldExecute, "success");
        settleExplain(oldExplain, "success");
        expect(await oldExecPromise).toBe("cancelled");
        await oldExplainPromise;
      });
      expect(onSettled).toHaveBeenCalledTimes(1);
      expect(onSettled).toHaveBeenCalledWith(
        expect.objectContaining({
          statement: "select 1",
          status: "cancelled",
        })
      );
      expect(result.current.explains[TAB_ID]).toBeUndefined();
      expect(result.current.executions[TAB_ID]).toMatchObject({
        rows: [],
        statement: "select 2",
        status: "running",
      });
      await act(async () => {
        newExecute.response.resolve([
          create(ExecuteQueryResponseSchema, {
            result: { case: "rowBatch", value: { rows: [ROW] } },
          }),
        ]);
        expect(await newExecPromise).toBe("success");
      });
      expect(result.current.executions[TAB_ID]).toMatchObject({
        rows: [ROW],
        statement: "select 2",
        status: "success",
      });
      expect(onSettled).toHaveBeenCalledTimes(2);
    } finally {
      await act(async () => {
        oldExecute.response.resolve([]);
        oldExplain.response.resolve({ plan: "" });
        newExecute.response.resolve([]);
        await Promise.all([oldExecPromise, oldExplainPromise, newExecPromise]);
      });
    }
  });

  test("does not show stale running state when switching database scope back without unmounting", async () => {
    const oldExecute = heldExecution();
    installExecutions({ "select 1": oldExecute });
    const { rerender, result } = renderExecution({
      databaseId: "db-a",
      instanceId: "local",
    });
    let oldExecPromise: Promise<unknown> | undefined;
    try {
      await act(async () => {
        oldExecPromise = result.current.run(TAB_ID, "select 1", {
          rowLimit: 100,
        });
        await oldExecute.started.promise;
      });
      rerender({ databaseId: "db-b", instanceId: "local" });
      rerender({ databaseId: "db-a", instanceId: "local" });
      expect(result.current.executions[TAB_ID]).toBeUndefined();
    } finally {
      await act(async () => {
        oldExecute.response.resolve([]);
        await oldExecPromise;
      });
    }
  });
});
