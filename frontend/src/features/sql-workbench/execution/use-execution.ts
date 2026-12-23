import { Code, ConnectError, createClient } from "@connectrpc/connect";
import { useEffect, useRef, useState } from "react";
import {
  describeSqlExecutionError,
  postgresServerFields,
  SQL_WORKBENCH_ERROR_CONTEXT,
} from "@/features/sql-workbench/execution/error";
import { useMountResource } from "@/hooks/use-mount-resource";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import type { AppUiError } from "@/lib/errors/types";
import { buildDatabaseName } from "@/lib/resources/names";
import { longRunningTransport } from "@/lib/rpc/transport";
import type { ExecuteQueryResponse } from "@/protogen/querylane/console/v1alpha1/sql_pb";
import {
  ExplainQueryRequest_Format,
  SQLService,
} from "@/protogen/querylane/console/v1alpha1/sql_pb";
import type {
  TableResultColumn,
  TableResultRow,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

import { createTabRequests } from "./tab-requests";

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

const EXECUTE_BATCH_SIZE = 500;
const MS_PER_SECOND = 1000;
const NANOS_PER_MS = 1_000_000;

const explainKey = (tabId: string) => `explain:${tabId}`;

const isCancellation = (error: unknown) =>
  error instanceof ConnectError && error.code === Code.Canceled;

const durationToMs = (
  duration: { nanos: number; seconds: bigint } | undefined
) => {
  if (!duration) {
    return 0;
  }

  return (
    Number(duration.seconds) * MS_PER_SECOND + duration.nanos / NANOS_PER_MS
  );
};

const patchForResponse = (response: ExecuteQueryResponse) => {
  const { result } = response;

  if (result.case === "columnMetadata") {
    const { columns } = result.value;

    return ((current) => ({
      ...current,
      columns,
    })) satisfies ExecutionPatch;
  }

  if (result.case === "rowBatch") {
    const { rows } = result.value;

    return ((current) => ({
      ...current,
      rows: [...current.rows, ...rows],
    })) satisfies ExecutionPatch;
  }

  if (result.case === "stats") {
    const stats = result.value;

    return ((current) => ({
      ...current,
      notices: stats.notices,
      stats: {
        commandTag: stats.commandTag,
        latencyMs: durationToMs(stats.latency),
        rowCount: Number(stats.rowCount),
        rowsAffected: Number(stats.rowsAffected),
        truncated: stats.truncated,
      },
    })) satisfies ExecutionPatch;
  }

  return null;
};

interface RowTally {
  received: number;
  reported?: number | undefined;
}

const tallyRows = (tally: RowTally, response: ExecuteQueryResponse) => {
  const { result } = response;

  if (result.case === "rowBatch") {
    return {
      ...tally,
      received: tally.received + result.value.rows.length,
    } satisfies RowTally;
  }

  if (result.case === "stats") {
    return {
      ...tally,
      reported: Number(result.value.rowCount),
    } satisfies RowTally;
  }

  return tally;
};

const initialExecution = (
  statement: string,
  rowLimit: number,
  startedAt: number
) =>
  ({
    columns: [],
    notices: [],
    rowLimit,
    rows: [],
    startedAt,
    statement,
    status: "running",
  }) satisfies SqlExecution;

const consumeStream = async ({
  defaultSchema,
  rowLimit,
  signal,
  statement,
  parent,
  onPatch,
}: {
  defaultSchema: string | undefined;
  rowLimit: number;
  signal: AbortSignal;
  statement: string;
  parent: string;
  onPatch: (update: ExecutionPatch) => void;
}) => {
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

  for await (const response of stream) {
    signal.throwIfAborted();

    tally = tallyRows(tally, response);

    const patch = patchForResponse(response);

    if (patch) {
      onPatch(patch);
    }
  }

  signal.throwIfAborted();

  return { rowCount: tally.reported ?? tally.received } satisfies {
    rowCount: number;
  };
};

const requestPlan = async ({
  base,
  parent,
  defaultSchema,
  signal,
}: {
  base: SqlExplain;
  parent: string;
  defaultSchema: string | undefined;
  signal: AbortSignal;
}) => {
  const client = createClient(SQLService, longRunningTransport);

  try {
    const response = await client.explainQuery(
      {
        analyze: base.analyze,
        buffers: base.analyze,
        defaultSchema: defaultSchema ?? "",
        format: ExplainQueryRequest_Format.JSON,
        parent,
        statement: base.statement,
      },
      { signal }
    );

    signal.throwIfAborted();

    return {
      ...base,
      latencyMs: durationToMs(response.latency),
      notices: response.notices,
      rawPlan: response.plan,
      status: "success",
    } satisfies SqlExplain;
  } catch (error) {
    if (isCancellation(error) || signal.aborted) {
      return { ...base, status: "cancelled" } satisfies SqlExplain;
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
    } satisfies SqlExplain;
  }
};

const withoutTab = <T>(current: Record<string, T>, tabId: string) => {
  const { [tabId]: _removed, ...rest } = current;

  return rest;
};

const historyErrorSummary = (error: AppUiError) => {
  const { message } = postgresServerFields(error);

  return message ?? error.summary;
};

const useSqlExecution = ({
  databaseId,
  instanceId,
  onSettled,
}: UseSqlExecutionInput) => {
  const [executions, setExecutions] = useState<Record<string, SqlExecution>>(
    {}
  );

  const [explains, setExplains] = useState<Record<string, SqlExplain>>({});
  const requests = useMountResource(createTabRequests);
  const settledRef = useRef(onSettled);
  const parent = buildDatabaseName(instanceId, databaseId);

  const keepSettledHandlerCurrent = function keepSettledHandlerCurrent() {
    settledRef.current = onSettled;
  };

  useEffect(keepSettledHandlerCurrent);

  const abortInFlightOnUnmount = function abortInFlightOnUnmount() {
    return requests.dispose;
  };

  useEffect(abortInFlightOnUnmount, [requests]);

  const patchExecution = (tabId: string, update: ExecutionPatch) => {
    setExecutions((current) => {
      const existing = current[tabId];

      return existing ? { ...current, [tabId]: update(existing) } : current;
    });
  };

  const cancel = (tabId: string) => {
    requests.cancel(tabId);
  };

  const cancelExplain = (tabId: string) => {
    requests.cancel(explainKey(tabId));
  };

  const settle = (
    tabId: string,
    context: { isCurrent: () => boolean; startedAt: number; statement: string },
    outcome:
      | { error: AppUiError; status: "error" }
      | { status: "cancelled" }
      | { rowCount: number; status: "success" }
  ) => {
    const finishedAt = Date.now();

    if (context.isCurrent()) {
      patchExecution(tabId, (current) => ({
        ...current,
        error: outcome.status === "error" ? outcome.error : undefined,
        finishedAt,
        status: outcome.status,
      }));
    }

    settledRef.current?.({
      durationMs: finishedAt - context.startedAt,
      errorSummary:
        outcome.status === "error"
          ? historyErrorSummary(outcome.error)
          : undefined,
      rowCount: outcome.status === "success" ? outcome.rowCount : undefined,
      startedAt: context.startedAt,
      statement: context.statement,
      status: outcome.status === "success" ? "ok" : outcome.status,
    });

    return outcome.status;
  };

  const run = async (
    tabId: string,
    statement: string,
    options: { defaultSchema?: string | undefined; rowLimit: number }
  ) =>
    await requests.replace(tabId, async ({ signal, isCurrent }) => {
      const startedAt = Date.now();
      const context = { startedAt, statement, isCurrent };

      setExecutions((current) => ({
        ...current,
        [tabId]: initialExecution(statement, options.rowLimit, startedAt),
      }));

      try {
        const { rowCount } = await consumeStream({
          defaultSchema: options.defaultSchema,
          rowLimit: options.rowLimit,
          signal,
          statement,
          parent,
          onPatch: (patch) => {
            patchExecution(tabId, patch);
          },
        });

        return settle(tabId, context, { rowCount, status: "success" });
      } catch (error) {
        if (isCancellation(error) || signal.aborted) {
          return settle(tabId, context, { status: "cancelled" });
        }

        return settle(tabId, context, {
          error: describeSqlExecutionError(
            normalizeAppUiError(error, SQL_WORKBENCH_ERROR_CONTEXT)
          ),
          status: "error",
        });
      }
    });

  const explain = async (
    tabId: string,
    statement: string,
    options: { analyze: boolean; defaultSchema?: string | undefined }
  ) => {
    await requests.replace(explainKey(tabId), async ({ signal, isCurrent }) => {
      const base: SqlExplain = {
        analyze: options.analyze,
        notices: [],
        startedAt: Date.now(),
        statement,
        status: "running",
      };

      setExplains((current) => ({ ...current, [tabId]: base }));

      const plan = await requestPlan({
        base,
        parent,
        defaultSchema: options.defaultSchema,
        signal,
      });

      if (isCurrent()) {
        setExplains((current) => ({ ...current, [tabId]: plan }));
      }
    });
  };

  const clear = (tabId: string) => {
    requests.discard(tabId);

    requests.discard(explainKey(tabId));

    setExecutions((current) => withoutTab(current, tabId));

    setExplains((current) => withoutTab(current, tabId));
  };

  return { cancel, cancelExplain, clear, executions, explain, explains, run };
};

export type {
  ExecutionSettledEvent,
  ExecutionStatus,
  SqlExecution,
  SqlExecutionStats,
  SqlExplain,
};

export { useSqlExecution };
