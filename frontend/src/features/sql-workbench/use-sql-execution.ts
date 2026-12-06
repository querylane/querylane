import { Code, ConnectError, createClient } from "@connectrpc/connect";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  describeSqlExecutionError,
  SQL_WORKBENCH_ERROR_CONTEXT,
} from "@/features/sql-workbench/sql-execution-error";
import { buildDatabaseName } from "@/lib/console-resources";
import { longRunningTransport } from "@/lib/transport";
import { normalizeAppUiError } from "@/lib/ui-error";
import type { AppUiError } from "@/lib/ui-error-types";
import {
  type ExecuteQueryResponse,
  ExplainQueryRequest_Format,
  SQLService,
} from "@/protogen/querylane/console/v1alpha1/sql_pb";
import type {
  TableResultColumn,
  TableResultRow,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

type ExecutionStatus = "cancelled" | "error" | "idle" | "running" | "success";

interface SqlExecutionStats {
  /** PostgreSQL's command tag ("SELECT 42", "SET"); empty when unknown. */
  commandTag: string;
  latencyMs: number;
  rowCount: number;
  rowsAffected: number;
  truncated: boolean;
}

interface SqlExecution {
  columns: TableResultColumn[];
  error?: AppUiError | undefined;
  finishedAt?: number | undefined;
  notices: string[];
  rowLimit: number;
  rows: TableResultRow[];
  startedAt: number;
  statement: string;
  stats?: SqlExecutionStats | undefined;
  status: ExecutionStatus;
}

interface SqlExplain {
  analyze: boolean;
  error?: AppUiError | undefined;
  latencyMs?: number | undefined;
  notices: string[];
  rawPlan?: string | undefined;
  startedAt: number;
  statement: string;
  status: ExecutionStatus;
}

interface ExecutionSettledEvent {
  durationMs: number;
  errorSummary?: string | undefined;
  rowCount?: number | undefined;
  startedAt: number;
  statement: string;
  status: "cancelled" | "error" | "ok";
}

interface UseSqlExecutionInput {
  databaseId: string;
  instanceId: string;
  onSettled?: ((event: ExecutionSettledEvent) => void) | undefined;
}

type ExecutionPatch = (current: SqlExecution) => SqlExecution;
type RequestLane = "execute" | "explain";
type SlotKey = `${RequestLane}:${string}`;

interface RequestSlot {
  controller: AbortController | null;
  onRevoke?: (() => void) | undefined;
  parent: string;
  token: number;
}

interface RequestRegistry {
  nextToken: number;
  slots: Map<SlotKey, RequestSlot>;
}

interface ScopedRecord<T> {
  byTab: Record<string, T>;
  parent: string;
}

const EXECUTE_BATCH_SIZE = 500;
const MS_PER_SECOND = 1000;
const NANOS_PER_MS = 1_000_000;
const EMPTY_EXECUTIONS: Record<string, SqlExecution> = {};
const EMPTY_EXPLAINS: Record<string, SqlExplain> = {};

function slotKey(lane: RequestLane, tabId: string): SlotKey {
  return `${lane}:${tabId}`;
}

function createRequestRegistry(): RequestRegistry {
  return {
    nextToken: 0,
    slots: new Map<SlotKey, RequestSlot>(),
  };
}

function claimSlot(
  registry: RequestRegistry,
  slot: {
    key: SlotKey;
    onRevoke?: () => void;
    parent: string;
  }
): { controller: AbortController; token: number } {
  registry.nextToken += 1;
  const token = registry.nextToken;
  const controller = new AbortController();
  const previous = registry.slots.get(slot.key);
  // Install the replacement owner before aborting the superseded controller so
  // synchronous abort listeners immediately observe that ownership has moved.
  registry.slots.set(slot.key, {
    controller,
    onRevoke: slot.onRevoke,
    parent: slot.parent,
    token,
  });
  previous?.controller?.abort();
  return { controller, token };
}

function ownsSlot(
  registry: RequestRegistry,
  key: SlotKey,
  token: number
): boolean {
  return registry.slots.get(key)?.token === token;
}

/**
 * Releases the AbortController when a request finishes while keeping its token
 * installed: React may flush queued stream/settlement updates after `finally`.
 */
function releaseController(
  registry: RequestRegistry,
  key: SlotKey,
  token: number
): void {
  const slot = registry.slots.get(key);
  if (slot?.token === token) {
    slot.controller = null;
    slot.onRevoke = undefined;
  }
}

function abortSlot(registry: RequestRegistry, key: SlotKey): void {
  const slot = registry.slots.get(key);
  if (!slot?.controller) {
    return;
  }
  const { controller } = slot;
  slot.controller = null;
  // Preserve slot.onRevoke until settlement (releaseController) or revocation
  // (revokeSlot / revokeParentSlots) so Cancel followed by Close/unmount before
  // the stream settles still records the cancelled history entry once.
  controller.abort();
}

function revokeSlot(
  registry: RequestRegistry,
  key: SlotKey,
  options: { notifyRevoke?: boolean | undefined } = {}
): void {
  const previous = registry.slots.get(key);
  registry.slots.delete(key);
  if (!previous) {
    return;
  }
  const { controller, onRevoke } = previous;
  previous.controller = null;
  previous.onRevoke = undefined;
  if (options.notifyRevoke === true) {
    onRevoke?.();
  }
  controller?.abort();
}

function revokeParentSlots(registry: RequestRegistry, parent: string): void {
  const revoked: {
    controller: AbortController | null;
    onRevoke: (() => void) | undefined;
  }[] = [];
  for (const [key, slot] of registry.slots) {
    if (slot.parent !== parent) {
      continue;
    }
    registry.slots.delete(key);
    if (!(slot.controller || slot.onRevoke)) {
      continue;
    }
    revoked.push({ controller: slot.controller, onRevoke: slot.onRevoke });
    slot.controller = null;
    slot.onRevoke = undefined;
  }
  for (const entry of revoked) {
    entry.onRevoke?.();
    entry.controller?.abort();
  }
}

function withScopedTab<T>(
  current: ScopedRecord<T>,
  entry: { parent: string; tabId: string; value: T }
): ScopedRecord<T> {
  const base = current.parent === entry.parent ? current.byTab : {};
  return {
    byTab: { ...base, [entry.tabId]: entry.value },
    parent: entry.parent,
  };
}

function withoutScopedTab<T>(
  current: ScopedRecord<T>,
  entry: { parent: string; tabId: string }
): ScopedRecord<T> {
  if (current.parent !== entry.parent || !(entry.tabId in current.byTab)) {
    return current;
  }
  const { [entry.tabId]: _removed, ...byTab } = current.byTab;
  return { byTab, parent: entry.parent };
}

function clearScopedParent<T>(
  current: ScopedRecord<T>,
  parent: string
): ScopedRecord<T> {
  return current.parent === parent ? { byTab: {}, parent: "" } : current;
}

function executionErrorOutcome(
  error: unknown,
  aborted: boolean
): { error: AppUiError; status: "error" } | { status: "cancelled" } {
  if (isCancellation(error) || aborted) {
    return { status: "cancelled" };
  }
  return {
    error: describeSqlExecutionError(
      normalizeAppUiError(error, SQL_WORKBENCH_ERROR_CONTEXT)
    ),
    status: "error",
  };
}

function explainFailure(
  base: Pick<SqlExplain, "analyze" | "notices" | "startedAt" | "statement">,
  error: unknown,
  aborted: boolean
): SqlExplain {
  if (isCancellation(error) || aborted) {
    return { ...base, status: "cancelled" };
  }
  return {
    ...base,
    error: describeSqlExecutionError(
      normalizeAppUiError(error, {
        ...SQL_WORKBENCH_ERROR_CONTEXT,
        action: "explain",
      })
    ),
    status: "error",
  };
}

function isActiveRequest(
  registry: RequestRegistry,
  request: { key: SlotKey; signal: AbortSignal; token: number }
): boolean {
  return (
    !request.signal.aborted && ownsSlot(registry, request.key, request.token)
  );
}

function isCancellation(error: unknown): boolean {
  return error instanceof ConnectError && error.code === Code.Canceled;
}

function durationToMs(
  duration: { nanos: number; seconds: bigint } | undefined
): number {
  if (!duration) {
    return 0;
  }
  return (
    Number(duration.seconds) * MS_PER_SECOND + duration.nanos / NANOS_PER_MS
  );
}

/** Maps one streamed response onto an execution state update. */
function patchForResponse(
  response: ExecuteQueryResponse
): ExecutionPatch | null {
  const { result } = response;
  switch (result.case) {
    case "columnMetadata": {
      const { columns } = result.value;
      return (current) => ({ ...current, columns });
    }
    case "rowBatch": {
      const { rows } = result.value;
      return (current) => ({ ...current, rows: [...current.rows, ...rows] });
    }
    case "stats": {
      const stats = result.value;
      return (current) => ({
        ...current,
        notices: stats.notices,
        stats: {
          commandTag: stats.commandTag,
          latencyMs: durationToMs(stats.latency),
          rowCount: Number(stats.rowCount),
          rowsAffected: Number(stats.rowsAffected),
          truncated: stats.truncated,
        },
      });
    }
    case undefined:
    default:
      return null;
  }
}

/**
 * Rows a run returned, counted as the stream arrives rather than read back
 * from state: history needs the count the moment the stream ends, before
 * React applies the updates. The server's final stats win over the tally.
 */
interface RowTally {
  received: number;
  reported?: number | undefined;
}

function tallyRows(tally: RowTally, response: ExecuteQueryResponse): RowTally {
  const { result } = response;
  if (result.case === "rowBatch") {
    return { ...tally, received: tally.received + result.value.rows.length };
  }
  if (result.case === "stats") {
    return { ...tally, reported: Number(result.value.rowCount) };
  }
  return tally;
}

function initialExecution(
  statement: string,
  rowLimit: number,
  startedAt: number
): SqlExecution {
  return {
    columns: [],
    notices: [],
    rowLimit,
    rows: [],
    startedAt,
    statement,
    status: "running",
  };
}

function useSqlExecution({
  databaseId,
  instanceId,
  onSettled,
}: UseSqlExecutionInput) {
  const parent = buildDatabaseName(instanceId, databaseId);
  const [executionStore, setExecutionStore] = useState<
    ScopedRecord<SqlExecution>
  >(() => ({ byTab: {}, parent }));
  const [explainStore, setExplainStore] = useState<ScopedRecord<SqlExplain>>(
    () => ({ byTab: {}, parent })
  );
  const registryRef = useRef<RequestRegistry | null>(null);
  const settledRef = useRef(onSettled);
  const executions =
    executionStore.parent === parent ? executionStore.byTab : EMPTY_EXECUTIONS;
  const explains =
    explainStore.parent === parent ? explainStore.byTab : EMPTY_EXPLAINS;

  function getRegistry(): RequestRegistry {
    registryRef.current ??= createRequestRegistry();
    return registryRef.current;
  }

  useEffect(function keepSettledHandlerCurrent() {
    settledRef.current = onSettled;
  });

  // Use layout cleanup so unmount/scope exit revokes ownership synchronously
  // during commit before any post-commit microtask can settle as success or
  // advance a multi-statement Run All loop.
  useLayoutEffect(
    function abortInFlightOnScopeExit() {
      return () => {
        if (registryRef.current) {
          revokeParentSlots(registryRef.current, parent);
        }
        setExecutionStore((current) => clearScopedParent(current, parent));
        setExplainStore((current) => clearScopedParent(current, parent));
      };
    },
    [parent]
  );

  function patchExecution(
    tabId: string,
    token: number,
    update: ExecutionPatch
  ) {
    const key = slotKey("execute", tabId);
    const registry = getRegistry();
    if (!ownsSlot(registry, key, token)) {
      return;
    }
    setExecutionStore((current) => {
      if (current.parent !== parent || !ownsSlot(registry, key, token)) {
        return current;
      }
      const existing = current.byTab[tabId];
      if (!existing) {
        return current;
      }
      return {
        byTab: { ...current.byTab, [tabId]: update(existing) },
        parent,
      };
    });
  }

  function commitExplain(tabId: string, token: number, next: SqlExplain) {
    const key = slotKey("explain", tabId);
    const registry = getRegistry();
    if (!ownsSlot(registry, key, token)) {
      return;
    }
    setExplainStore((current) =>
      ownsSlot(registry, key, token)
        ? withScopedTab(current, { parent, tabId, value: next })
        : current
    );
  }

  function cancel(tabId: string) {
    abortSlot(getRegistry(), slotKey("execute", tabId));
  }

  function cancelExplain(tabId: string) {
    abortSlot(getRegistry(), slotKey("explain", tabId));
  }

  async function consumeStream({
    defaultSchema,
    key,
    rowLimit,
    signal,
    statement,
    tabId,
    token,
  }: {
    defaultSchema: string | undefined;
    key: SlotKey;
    rowLimit: number;
    signal: AbortSignal;
    statement: string;
    tabId: string;
    token: number;
  }): Promise<{ rowCount: number }> {
    const client = createClient(SQLService, longRunningTransport);
    const stream = client.executeQuery(
      {
        batchSize: EXECUTE_BATCH_SIZE,
        defaultSchema: defaultSchema ?? "",
        parent,
        rowLimit,
        statement,
      },
      { signal }
    );
    let tally: RowTally = { received: 0 };
    const registry = getRegistry();
    const active = { key, signal, token };
    for await (const response of stream) {
      if (!isActiveRequest(registry, active)) {
        break;
      }
      tally = tallyRows(tally, response);
      const patch = patchForResponse(response);
      if (patch) {
        patchExecution(tabId, token, patch);
      }
    }
    return { rowCount: tally.reported ?? tally.received };
  }

  function settle(
    tabId: string,
    context: {
      key: SlotKey;
      startedAt: number;
      statement: string;
      token: number;
    },
    outcome:
      | { error: AppUiError; status: "error" }
      | { status: "cancelled" }
      | { rowCount: number; status: "success" }
  ): ExecutionStatus {
    if (!ownsSlot(getRegistry(), context.key, context.token)) {
      return "cancelled";
    }
    const finishedAt = Date.now();
    patchExecution(tabId, context.token, (current) => ({
      ...current,
      error: outcome.status === "error" ? outcome.error : undefined,
      finishedAt,
      status: outcome.status,
    }));
    settledRef.current?.({
      durationMs: finishedAt - context.startedAt,
      errorSummary:
        outcome.status === "error"
          ? (outcome.error.postgres?.serverFields["message"] ??
            outcome.error.summary)
          : undefined,
      rowCount: outcome.status === "success" ? outcome.rowCount : undefined,
      startedAt: context.startedAt,
      statement: context.statement,
      status: outcome.status === "success" ? "ok" : outcome.status,
    });
    return outcome.status;
  }

  async function run(
    tabId: string,
    statement: string,
    options: { defaultSchema?: string | undefined; rowLimit: number }
  ): Promise<ExecutionStatus> {
    const key = slotKey("execute", tabId);
    const registry = getRegistry();
    const startedAt = Date.now();
    const { controller, token } = claimSlot(registry, {
      key,
      onRevoke: () => {
        settledRef.current?.({
          durationMs: Date.now() - startedAt,
          startedAt,
          statement,
          status: "cancelled",
        });
      },
      parent,
    });
    const context = { key, startedAt, statement, token };
    const initial = initialExecution(statement, options.rowLimit, startedAt);
    setExecutionStore((current) =>
      ownsSlot(registry, key, token)
        ? withScopedTab(current, { parent, tabId, value: initial })
        : current
    );
    try {
      const { rowCount } = await consumeStream({
        defaultSchema: options.defaultSchema,
        key,
        rowLimit: options.rowLimit,
        signal: controller.signal,
        statement,
        tabId,
        token,
      });
      return settle(
        tabId,
        context,
        controller.signal.aborted
          ? { status: "cancelled" }
          : { rowCount, status: "success" }
      );
    } catch (error) {
      if (!ownsSlot(registry, key, token)) {
        return "cancelled";
      }
      return settle(
        tabId,
        context,
        executionErrorOutcome(error, controller.signal.aborted)
      );
    } finally {
      releaseController(registry, key, token);
    }
  }

  async function explain(
    tabId: string,
    statement: string,
    options: { analyze: boolean; defaultSchema?: string | undefined }
  ): Promise<void> {
    const key = slotKey("explain", tabId);
    const registry = getRegistry();
    const { controller, token } = claimSlot(registry, { key, parent });
    const startedAt = Date.now();
    const base = {
      analyze: options.analyze,
      notices: [],
      startedAt,
      statement,
    };
    commitExplain(tabId, token, { ...base, status: "running" });
    const client = createClient(SQLService, longRunningTransport);
    try {
      const response = await client.explainQuery(
        {
          analyze: options.analyze,
          buffers: options.analyze,
          defaultSchema: options.defaultSchema ?? "",
          format: ExplainQueryRequest_Format.JSON,
          parent,
          statement,
        },
        { signal: controller.signal }
      );
      const next: SqlExplain = controller.signal.aborted
        ? { ...base, status: "cancelled" }
        : {
            ...base,
            latencyMs: durationToMs(response.latency),
            notices: response.notices,
            rawPlan: response.plan,
            status: "success",
          };
      commitExplain(tabId, token, next);
    } catch (error) {
      if (!ownsSlot(registry, key, token)) {
        return;
      }
      commitExplain(
        tabId,
        token,
        explainFailure(base, error, controller.signal.aborted)
      );
    } finally {
      releaseController(registry, key, token);
    }
  }

  function clear(tabId: string) {
    const registry = getRegistry();
    // Closing a running tab has no undo: emit its cancelled history entry once
    // before aborting so the operator can still recover the statement.
    revokeSlot(registry, slotKey("execute", tabId), { notifyRevoke: true });
    revokeSlot(registry, slotKey("explain", tabId));
    setExecutionStore((current) =>
      withoutScopedTab(current, { parent, tabId })
    );
    setExplainStore((current) => withoutScopedTab(current, { parent, tabId }));
  }

  return { cancel, cancelExplain, clear, executions, explain, explains, run };
}

export type {
  ExecutionSettledEvent,
  ExecutionStatus,
  SqlExecution,
  SqlExecutionStats,
  SqlExplain,
};
export { useSqlExecution };
