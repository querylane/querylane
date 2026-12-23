"use client";

import { Ban, LoaderCircle, Waypoints } from "lucide-react";
import { lazy, Suspense } from "react";
import { AppInlineError } from "@/components/shell/errors/error-view";
import type { SqlExplain } from "@/features/sql-workbench/execution/use-execution";
import { ResultsPlaceholder } from "@/features/sql-workbench/results/placeholder";

const ExplainPlanView = lazy(async () => {
  const loaded = await import("@/features/query-plan/explain-plan-view");

  return {
    default: loaded.ExplainPlanView,
  };
});

const PlanBody = ({ explain }: { explain: SqlExplain | undefined }) => {
  if (!explain) {
    return (
      <ResultsPlaceholder
        description="Use Explain to see how PostgreSQL will run the statement, or Explain analyze to run it and measure each step."
        icon={Waypoints}
        title="No plan yet"
      />
    );
  }

  if (explain.status === "running") {
    return (
      <ResultsPlaceholder
        description={
          explain.analyze
            ? "Running the statement to measure the plan."
            : "Asking PostgreSQL for the plan."
        }
        icon={LoaderCircle}
        title="Explaining"
      />
    );
  }

  if (explain.status === "error" && explain.error) {
    return (
      <div className="flex-1 overflow-auto p-4">
        <AppInlineError error={explain.error} />
      </div>
    );
  }

  if (explain.status === "cancelled") {
    return (
      <ResultsPlaceholder
        description="Explain was stopped before PostgreSQL returned a plan."
        icon={Ban}
        title="Cancelled"
      />
    );
  }

  return (
    <Suspense
      fallback={
        <ResultsPlaceholder
          description="Loading the plan explorer."
          icon={LoaderCircle}
          title="Loading plan"
        />
      }
    >
      <ExplainPlanView
        analyze={explain.analyze}
        rawPlan={explain.rawPlan ?? ""}
      />
    </Suspense>
  );
};

export { PlanBody };
