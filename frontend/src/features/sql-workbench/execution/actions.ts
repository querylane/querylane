"use client";

import { toast } from "@ui-sdk/react/toast";
import {
  type SqlStatement,
  splitSqlStatements,
} from "@/features/sql-workbench/editor/statements";
import type { RowLimit } from "@/features/sql-workbench/execution/row-limit";
import type { useSqlExecution } from "@/features/sql-workbench/execution/use-execution";
import type { ResultsTab } from "@/features/sql-workbench/results/active-tab";
import type { SqlTab } from "@/features/sql-workbench/workspace/records";
import { isNonEmptyString } from "@/lib/value-guards";

function useWorkbenchExecutionActions({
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
}) {
  const activeExecution = execution.executions[activeTab.id];
  const isRunning = activeExecution?.status === "running";
  const statements = splitSqlStatements(activeTab.text);

  function runCurrent() {
    if (isRunning) {
      return undefined;
    }

    const pending = currentStatements();

    if (pending.length === 0) {
      return undefined;
    }

    setResultsTab("results");

    return runSequence(pending);
  }

  async function runSequence(pending: readonly SqlStatement[]) {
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
  }

  function runAll() {
    if (isRunning || statements.length === 0) {
      return undefined;
    }

    setResultsTab("results");

    return runSequence(statements);
  }

  function retryActiveExecution() {
    if (!activeExecution) {
      return runCurrent();
    }

    return execution.run(activeTab.id, activeExecution.statement, {
      defaultSchema: activeTab.defaultSchema,
      rowLimit: activeExecution.rowLimit,
    });
  }

  function explain(analyze: boolean) {
    const pending = currentStatements();

    if (pending.length > 1) {
      toast.info("Explain one statement at a time", {
        description: "Select a single statement, or place the cursor in one.",
      });

      return undefined;
    }

    const statement = pending[0]?.text;

    if (isNonEmptyString(statement)) {
      setResultsTab("plan");

      return execution.explain(activeTab.id, statement, {
        analyze,
        defaultSchema: activeTab.defaultSchema,
      });
    }

    return undefined;
  }

  return {
    explain,
    retryActiveExecution,
    runAll,
    runCurrent,
    statementCount: statements.length,
  };
}

export { useWorkbenchExecutionActions };
