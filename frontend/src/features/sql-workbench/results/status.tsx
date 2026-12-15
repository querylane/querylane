"use client";

import { Ban, LoaderCircle, TriangleExclamationPoint } from "lucide-react";
import {
  formatCount,
  formatDurationMs,
  formatRowCount,
} from "@/features/sql-workbench/display-format";
import type { SqlExecution } from "@/features/sql-workbench/execution/use-execution";

const elapsedMs = (execution: SqlExecution) => {
  if (execution.stats) {
    return execution.stats.latencyMs;
  }

  return typeof execution.finishedAt === "number" &&
    execution.finishedAt !== 0 &&
    !Number.isNaN(execution.finishedAt)
    ? execution.finishedAt - execution.startedAt
    : 0;
};

const RunningStatus = ({ execution }: { execution: SqlExecution }) => (
  <span className="flex items-center gap-2 text-muted-foreground">
    <LoaderCircle
      aria-hidden="true"
      className="size-3.5 motion-safe:animate-spin"
    />
    Running…
    {execution.rows.length > 0
      ? ` ${formatCount(execution.rows.length)} rows so far`
      : null}
  </span>
);

const SuccessStatus = ({ execution }: { execution: SqlExecution }) => {
  const rowCount = execution.stats?.rowCount ?? execution.rows.length;
  const isCommand = execution.columns.length === 0;
  const commandTag = execution.stats?.commandTag;

  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {isCommand ? (
        <span className="font-mono font-medium">
          {(commandTag ?? "") || "Done"}
        </span>
      ) : (
        <span className="font-medium">{formatRowCount(rowCount)}</span>
      )}
      <span className="text-muted-foreground">
        {formatDurationMs(elapsedMs(execution))}
      </span>
      {execution.stats?.truncated === true ? (
        <span className="flex items-center gap-1 text-chart-4">
          <TriangleExclamationPoint aria-hidden="true" className="size-3.5" />
          Stopped at the {formatCount(execution.rowLimit)} row limit
        </span>
      ) : null}
    </span>
  );
};

const CancelledStatus = ({ execution }: { execution: SqlExecution }) => (
  <span className="flex items-center gap-1.5 text-muted-foreground">
    <Ban aria-hidden="true" className="size-3.5" />
    Cancelled after {formatDurationMs(elapsedMs(execution))}
    {execution.rows.length > 0
      ? ` · ${formatRowCount(execution.rows.length)} received`
      : ""}
  </span>
);

const ExecutionStatusLine = ({ execution }: { execution: SqlExecution }) => {
  if (execution.status === "running") {
    return <RunningStatus execution={execution} />;
  }

  if (execution.status === "success") {
    return <SuccessStatus execution={execution} />;
  }

  if (execution.status === "cancelled") {
    return <CancelledStatus execution={execution} />;
  }

  if (execution.status === "error") {
    return (
      <span className="flex items-center gap-1.5 text-destructive">
        <TriangleExclamationPoint aria-hidden="true" className="size-3.5" />
        {execution.error?.title ?? "Query failed"}
      </span>
    );
  }

  return null;
};

export { ExecutionStatusLine };
