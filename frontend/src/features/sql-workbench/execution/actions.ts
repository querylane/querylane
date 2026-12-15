"use client";

import { toast } from "@ui-sdk/react/toast";
import type { SqlStatement } from "@/features/sql-workbench/editor/statements";
import { splitSqlStatements } from "@/features/sql-workbench/editor/statements";
import type { RowLimit } from "@/features/sql-workbench/execution/row-limit";
import type { useSqlExecution } from "@/features/sql-workbench/execution/use-execution";
import type { ResultsTab } from "@/features/sql-workbench/results/active-tab";
import type { SqlTab } from "@/features/sql-workbench/workspace/records";
import { isNonEmptyString } from "@/lib/value-guards";

const useWorkbenchExecutionActions = ({
  activeTab,
  currentStatements,
  execution,
  rowLimit,
  setResultsTab,
}: {
  activeTab: SqlTab;
  currentStatements: () => SqlStatement[];
  execution: ReturnType<typeof useSqlExecution>;
  rowLimit: RowLimit;
  setResultsTab: (tab: ResultsTab) => void;
}) => {
  const activeExecution = execution.executions[activeTab.id];
  const isRunning = activeExecution?.status === "running";
  const statements = splitSqlStatements(activeTab.text);

  const runCurrent = async () => {
    if (isRunning) {
      return;
    }

    const pending = currentStatements();

    if (pending.length === 0) {
      return;
    }

    setResultsTab("results");

    await runSequence(pending);
  };

  const runSequence = async (pending: readonly SqlStatement[]) => {
    const [next, ...rest] = pending;

    if (!next) {
      return;
    }

    const status = await execution.run(activeTab.id, next.text, {
      defaultSchema: activeTab.defaultSchema,
      rowLimit,
    });

    if (status === "success") {
      await runSequence(rest);
    }
  };

  const runAll = async () => {
    if (isRunning || statements.length === 0) {
      return;
    }

    setResultsTab("results");

    await runSequence(statements);
  };

  const retryActiveExecution = async () => {
    if (!activeExecution) {
      await runCurrent();

      return;
    }

    await execution.run(activeTab.id, activeExecution.statement, {
      defaultSchema: activeTab.defaultSchema,
      rowLimit: activeExecution.rowLimit,
    });
  };

  const explain = async (analyze: boolean) => {
    const pending = currentStatements();

    if (pending.length > 1) {
      toast.info("Explain one statement at a time", {
        description: "Select a single statement, or place the cursor in one.",
      });

      return;
    }

    const statement = pending[0]?.text;

    if (isNonEmptyString(statement)) {
      setResultsTab("plan");

      await execution.explain(activeTab.id, statement, {
        analyze,
        defaultSchema: activeTab.defaultSchema,
      });
    }
  };

  return {
    explain,
    retryActiveExecution,
    runAll,
    runCurrent,
    statementCount: statements.length,
  };
};

export { useWorkbenchExecutionActions };
