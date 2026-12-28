"use client";

import { cn } from "cn";
import {
  Ban,
  CircleCheck,
  LoaderCircle,
  MessageSquareText,
  Table2,
  Waypoints,
} from "lucide-react";
import { AppInlineError } from "@/components/shell/errors/error-view";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/querylane/layout/tabs";
import { canRetrySqlExecution } from "@/features/sql-workbench/execution/error";
import type {
  SqlExecution,
  SqlExplain,
} from "@/features/sql-workbench/execution/use-execution";
import type { ResultsTab } from "@/features/sql-workbench/results/active-tab";
import { parseResultsTab } from "@/features/sql-workbench/results/active-tab";
import { sqlResultColumnOptions } from "@/features/sql-workbench/results/columns";
import {
  describeCommandOutcome,
  gridEmptyState,
} from "@/features/sql-workbench/results/command-outcome";
import { ExportMenu } from "@/features/sql-workbench/results/export-menu";
import { SqlResultsGrid } from "@/features/sql-workbench/results/grid";
import { ResultsPlaceholder } from "@/features/sql-workbench/results/placeholder";
import { PlanBody } from "@/features/sql-workbench/results/plan";
import { ExecutionStatusLine } from "@/features/sql-workbench/results/status";
import type { AppUiError } from "@/lib/errors/types";
import { useListColumnSelection } from "@/lib/lists/columns";
import { isNonEmptyString } from "@/lib/value-guards";

const CommandResult = ({ execution }: { execution: SqlExecution }) => {
  const outcome = describeCommandOutcome({
    commandTag: execution.stats?.commandTag,
    rowsAffected: execution.stats?.rowsAffected,
  });

  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center"
      data-querylane-slot="sql-command-result"
    >
      <CircleCheck aria-hidden="true" className="size-6 text-success" />
      {isNonEmptyString(outcome.tag) ? (
        <code className="rounded-md bg-muted px-2 py-0.5 font-mono text-sm font-medium">
          {outcome.tag}
        </code>
      ) : (
        <p className="text-sm font-medium">{outcome.title}</p>
      )}
      <p className="max-w-md text-sm text-muted-foreground">
        {outcome.description}
      </p>
    </div>
  );
};

const ExecutionError = ({
  error,
  onRetry,
}: {
  error: AppUiError;
  onRetry: () => Promise<unknown> | undefined;
}) => {
  const retryable = canRetrySqlExecution(error);

  return (
    <div className="flex-1 overflow-auto p-4">
      <AppInlineError
        error={error}
        onRetry={retryable ? onRetry : undefined}
        reportBug={retryable ? undefined : false}
      />
    </div>
  );
};

const ResultsBody = ({
  columnSelection,
  execution,
  onRetry,
}: {
  columnSelection: ReturnType<typeof useListColumnSelection>;
  execution: SqlExecution | undefined;
  onRetry: () => Promise<unknown> | undefined;
}) => {
  if (!execution) {
    return (
      <ResultsPlaceholder
        description="Write a statement above and press ⌘/Ctrl + Enter. Results appear here, capped at the row limit."
        icon={Table2}
        title="No results yet"
      />
    );
  }

  if (execution.status === "error" && execution.error) {
    return <ExecutionError error={execution.error} onRetry={onRetry} />;
  }

  if (execution.columns.length > 0) {
    return (
      <SqlResultsGrid
        columnSelection={columnSelection}
        columns={execution.columns}
        emptyState={gridEmptyState({
          rowCount: execution.rows.length,
          status: execution.status,
        })}
        resultKey={String(execution.startedAt)}
        rows={execution.rows}
      />
    );
  }

  if (execution.status === "success") {
    return <CommandResult execution={execution} />;
  }

  if (execution.status === "running") {
    return (
      <ResultsPlaceholder
        description="Waiting for the first rows from PostgreSQL."
        icon={LoaderCircle}
        title="Running"
      />
    );
  }

  if (execution.status === "cancelled") {
    return (
      <ResultsPlaceholder
        description="The statement was cancelled before PostgreSQL returned any rows."
        icon={Ban}
        title="Cancelled"
      />
    );
  }

  return (
    <ResultsPlaceholder
      description="The statement ended without returning columns."
      icon={Table2}
      title="No result set"
    />
  );
};

const keyedNotices = (notices: string[]) => {
  const seen = new Map<string, number>();

  return notices.map((text) => {
    const occurrence = seen.get(text) ?? 0;

    seen.set(text, occurrence + 1);

    return { key: `${occurrence}:${text}`, text };
  });
};

const MessagesBody = ({
  execution,
  explain,
}: {
  execution: SqlExecution | undefined;
  explain: SqlExplain | undefined;
}) => {
  const notices = keyedNotices([
    ...(execution?.notices ?? []),
    ...(explain?.notices ?? []),
  ]);

  if (notices.length === 0) {
    return (
      <ResultsPlaceholder
        description="PostgreSQL can send text alongside a result: NOTICE and WARNING lines raised by functions, triggers and DO blocks, or hints about deprecated settings. The last run sent none."
        icon={MessageSquareText}
        title="No messages"
      />
    );
  }

  return (
    <ol className="flex-1 overflow-auto px-4 py-3 font-mono text-xs leading-relaxed">
      {notices.map((notice) => (
        <li
          className="border-b border-border py-1.5 last:border-b-0"
          key={notice.key}
        >
          {notice.text}
        </li>
      ))}
    </ol>
  );
};

const CountPill = ({ count }: { count: number }) => {
  if (count === 0) {
    return null;
  }

  return (
    <span className="rounded-full bg-muted px-1.5 font-mono text-xs tabular-nums">
      {count}
    </span>
  );
};

const ResultsToolbar = ({
  activeTab,
  execution,
  messageCount,
  onTabChange,
}: {
  activeTab: ResultsTab;
  execution: SqlExecution | undefined;
  messageCount: number;
  onTabChange: (tab: ResultsTab) => void;
}) => {
  const changeTab = (value: unknown) => {
    onTabChange(parseResultsTab(value));
  };

  return (
    <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 border-b border-border px-2">
      <Tabs onValueChange={changeTab} value={activeTab}>
        <TabsList className="h-8" presentation="sql-results" variant="line">
          <TabsTrigger
            className="h-8"
            presentation="sql-compact"
            value="results"
          >
            <Table2 aria-hidden="true" className="size-3.5" />
            Results
          </TabsTrigger>
          <TabsTrigger
            className="h-8"
            presentation="sql-compact"
            value="messages"
          >
            <MessageSquareText aria-hidden="true" className="size-3.5" />
            Messages
            <CountPill count={messageCount} />
          </TabsTrigger>
          <TabsTrigger className="h-8" presentation="sql-compact" value="plan">
            <Waypoints aria-hidden="true" className="size-3.5" />
            Plan
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex items-center gap-3 pr-1 text-xs">
        {execution && activeTab !== "plan" ? (
          <ExecutionStatusLine execution={execution} />
        ) : null}
        {execution && activeTab === "results" ? (
          <ExportMenu execution={execution} />
        ) : null}
      </div>
    </div>
  );
};

const SqlResultsPane = ({
  activeTab,
  execution,
  explain,
  onRetry,
  onTabChange,
}: {
  activeTab: ResultsTab;
  execution: SqlExecution | undefined;
  explain: SqlExplain | undefined;
  onRetry: () => Promise<unknown> | undefined;
  onTabChange: (tab: ResultsTab) => void;
}) => {
  const columnOptions = sqlResultColumnOptions(execution?.columns ?? []);
  const columnSelection = useListColumnSelection("sql-results", columnOptions);

  const messageCount =
    (execution?.notices.length ?? 0) + (explain?.notices.length ?? 0);

  return (
    <section
      aria-label="Query output"
      className="flex h-full min-h-0 flex-1 flex-col bg-background"
    >
      <ResultsToolbar
        activeTab={activeTab}
        execution={execution}
        messageCount={messageCount}
        onTabChange={onTabChange}
      />
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col",
          activeTab !== "results" && "hidden"
        )}
      >
        <ResultsBody
          columnSelection={columnSelection}
          execution={execution}
          onRetry={onRetry}
        />
      </div>
      {activeTab === "messages" ? (
        <MessagesBody execution={execution} explain={explain} />
      ) : null}
      {activeTab === "plan" ? <PlanBody explain={explain} /> : null}
    </section>
  );
};

export { SqlResultsPane };
