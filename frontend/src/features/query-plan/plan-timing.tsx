import { Button } from "@/components/ui/querylane/buttons/button";
import { formatPlanMs } from "@/features/sql-workbench/display-format";
import type { PlanNode } from "./explain-plan-model";
import { planNodeTitle } from "./explain-plan-model";

const PERCENT = 100;

const PlanTiming = ({
  nodes,
  selectedId,
  onSelect,
}: {
  nodes: PlanNode[];
  selectedId: string;
  onSelect: (node: PlanNode) => void;
}) => {
  if (nodes.every((node) => node.exclusiveMs === undefined)) {
    return (
      <p className="min-h-48 min-w-0 flex-1 p-4 text-xs text-muted-foreground">
        {nodes.some((node) => node.parallel === true)
          ? "Self time is unavailable for parallel or asynchronous work."
          : "No self timings reported. Use Explain analyze to measure operator work."}
      </p>
    );
  }

  const ranked = nodes.toSorted(
    (a, b) => (b.exclusiveMs ?? -1) - (a.exclusiveMs ?? -1)
  );

  const maximum = Math.max(0, ...nodes.map((node) => node.exclusiveMs ?? 0));

  return (
    <section
      aria-label="Plan timing"
      className="min-h-48 min-w-0 flex-1 overflow-auto p-4"
    >
      <p className="mb-4 text-xs text-muted-foreground">
        Approximate self work across loops, highest first. Not a timeline.
      </p>
      <ol aria-label="Operator work" className="space-y-3">
        {ranked.map((node) => {
          const selectNode = () => {
            onSelect(node);
          };

          return (
            <li className="rounded-lg border p-3" key={node.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  aria-label={`Inspect ${planNodeTitle(node)}`}
                  aria-pressed={selectedId === node.id}
                  className="h-auto max-w-full"
                  onClick={selectNode}
                  presentation="sql-plan-node"
                  type="button"
                  variant="ghost"
                >
                  <span className="truncate">{planNodeTitle(node)}</span>
                </Button>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {node.exclusiveMs === undefined
                    ? "Not measured"
                    : formatPlanMs(node.exclusiveMs)}
                </span>
              </div>
              <div
                aria-hidden="true"
                className="mt-2 h-2 overflow-hidden rounded-sm bg-muted"
              >
                <div
                  className="h-full w-(--plan-share) rounded-sm bg-chart-2/55"
                  style={{
                    "--plan-share": `${maximum > 0 ? ((node.exclusiveMs ?? 0) / maximum) * PERCENT : 0}%`,
                  }}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

export { PlanTiming };
