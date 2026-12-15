import { cn } from "cn";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/querylane/buttons/button";
import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/querylane/overlays/dropdown-menu/choices";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/querylane/overlays/dropdown-menu/dropdown-menu";
import {
  formatCount,
  formatPlanMs,
} from "@/features/sql-workbench/display-format";
import { isNonEmptyString } from "@/lib/value-guards";
import type { ExplainPlan, PlanNode } from "./explain-plan-model";
import { planNodeTitle } from "./explain-plan-model";

const renderSelection = (menuProps: React.ComponentPropsWithRef<"div">) => (
  <section aria-label="Self work selection">
    <div {...menuProps} />
  </section>
);

const PERCENT = 100;

const PlanOverview = ({
  plan,
  nodes,
  selectedId,
  onSelect,
}: {
  plan: ExplainPlan;
  nodes: PlanNode[];
  selectedId: string;
  onSelect: (node: PlanNode) => void;
}) => {
  const ranked = nodes
    .filter((node) => (node.exclusiveMs ?? 0) > 0)
    .toSorted((a, b) => (b.exclusiveMs ?? 0) - (a.exclusiveMs ?? 0));

  const total = ranked.reduce((sum, node) => sum + (node.exclusiveMs ?? 0), 0);
  const [hotspot] = ranked;

  const inspectHotspot = () => {
    if (hotspot) {
      onSelect(hotspot);
    }
  };

  const selectById = (value: unknown) => {
    const node = ranked.find((candidate) => candidate.id === value);

    if (node) {
      onSelect(node);
    }
  };

  return (
    <div className="border-b bg-card px-4 py-3 @3xl:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <SummaryNumbers count={nodes.length} plan={plan} />
        {hotspot && total > 0 ? (
          <Button
            aria-description={`Inspect ${planNodeTitle(hotspot)}`}
            className="h-auto max-w-full justify-start"
            onClick={inspectHotspot}
            presentation="sql-plan-node"
            type="button"
            variant="ghost"
          >
            <span className="min-w-0 text-left">
              <span className="block text-xs text-muted-foreground">
                Largest available self work ≈
              </span>
              <span className="mt-1 flex items-center gap-2 text-xs">
                <span className="truncate">
                  {hotspot.relationName ?? hotspot.nodeType}
                </span>
                <span className="font-mono text-warning-700 tabular-nums dark:text-warning-400">
                  {Math.round(((hotspot.exclusiveMs ?? 0) / total) * PERCENT)}%
                </span>
                <span aria-hidden="true">↗</span>
              </span>
            </span>
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">
            {plan.root.parallel === true
              ? "Parallel work · self time unavailable"
              : "No self-work profile"}
          </p>
        )}
      </div>
      {total > 0 ? (
        <fieldset
          aria-label="Approximate self work distribution"
          className="mt-3"
        >
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  aria-label="Inspect self work distribution"
                  presentation="plan-work"
                  type="button"
                  variant="ghost"
                />
              }
            >
              <span
                aria-hidden="true"
                className="flex h-2.5 min-w-0 flex-1 gap-0.5 overflow-hidden rounded-sm"
              >
                {ranked.map((node) => (
                  <span
                    className={cn(
                      "h-full w-(--plan-share) shrink",
                      node.id === hotspot?.id ? "bg-chart-4" : "bg-chart-2/55",
                      node.id === selectedId &&
                        "ring-1 ring-foreground ring-inset"
                    )}
                    key={node.id}
                    style={{
                      "--plan-share": `${((node.exclusiveMs ?? 0) / total) * PERCENT}%`,
                    }}
                  />
                ))}
              </span>
              <ChevronDown aria-hidden="true" className="size-3.5 shrink-0" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              aria-label="Self work operations"
              render={renderSelection}
            >
              <DropdownMenuRadioGroup
                onValueChange={selectById}
                value={selectedId}
              >
                {ranked.map((node) => (
                  <DropdownMenuRadioItem
                    aria-label={`Inspect work for ${planNodeTitle(node)}: ${formatPlanMs(node.exclusiveMs ?? 0)}`}
                    closeOnClick={true}
                    key={node.id}
                    value={node.id}
                  >
                    {planNodeTitle(node)}
                    <span className="ml-auto pl-4 font-mono text-xs text-muted-foreground">
                      {formatPlanMs(node.exclusiveMs ?? 0)}
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </fieldset>
      ) : null}
      <PlannerAdvice plan={plan} />
    </div>
  );
};

const PlannerAdvice = ({ plan }: { plan: ExplainPlan }) => {
  if (
    !(
      isNonEmptyString(plan.generatedAdvice) ||
      isNonEmptyString(plan.suppliedAdvice)
    )
  ) {
    return null;
  }

  return (
    <details className="mt-3 border-t pt-3 text-xs">
      <summary className="cursor-pointer font-medium">Planner advice</summary>
      <p className="mt-2 text-muted-foreground">
        Reported by PostgreSQL. Querylane does not apply advice.
      </p>
      <dl className="mt-3 space-y-3">
        {[
          { label: "Generated plan advice", value: plan.generatedAdvice },
          { label: "Supplied plan advice", value: plan.suppliedAdvice },
        ].map(({ label, value }) =>
          isNonEmptyString(value) ? (
            <div key={label}>
              <dt className="mb-1 text-muted-foreground">{label}</dt>
              <dd className="rounded-md bg-muted/60 p-2 font-mono wrap-break-word whitespace-pre-wrap">
                {value}
              </dd>
            </div>
          ) : null
        )}
      </dl>
    </details>
  );
};

const SummaryNumbers = ({
  plan,
  count,
}: {
  plan: ExplainPlan;
  count: number;
}) => {
  const rows = plan.root.actualRows ?? plan.root.planRows;

  const cost =
    plan.root.totalCost === undefined ? "—" : formatCount(plan.root.totalCost);

  return (
    <div className="flex items-center gap-6">
      <div>
        <p className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
          {plan.executionTimeMs === undefined
            ? "Estimated cost"
            : "Execution time"}
        </p>
        <p className="text-2xl font-medium tracking-tight tabular-nums">
          {plan.executionTimeMs === undefined
            ? cost
            : formatPlanMs(plan.executionTimeMs)}
        </p>
      </div>
      <div className="border-l pl-6 text-xs">
        <p className="font-medium tabular-nums">
          {rows === undefined ? "—" : formatCount(rows)}{" "}
          <span className="font-normal text-muted-foreground">
            rows {plan.root.actualRows === undefined ? "estimated" : "returned"}
          </span>
        </p>
        <p className="mt-2 text-muted-foreground">
          {count} operations
          {plan.planningTimeMs === undefined
            ? ""
            : ` · ${formatPlanMs(plan.planningTimeMs)} planning`}
        </p>
      </div>
    </div>
  );
};

export { PlanOverview };
