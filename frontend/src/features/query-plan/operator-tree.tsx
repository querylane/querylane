import { cn } from "cn";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { RefObject } from "react";
import { Button } from "@/components/ui/querylane/buttons/button";
import {
  formatCount,
  formatPlanMs,
} from "@/features/sql-workbench/display-format";
import { isNonEmptyString } from "@/lib/value-guards";
import type { PlanNode } from "./explain-plan-model";
import { planNodeTitle } from "./explain-plan-model";
import type { PlanMetric } from "./metrics";
import { METRICS, planMetricValue } from "./metrics";

const LANE_WIDTH = 16;
const ROW_HEIGHT = 44;
const HOT_SHARE = 0.5;
const PERCENT = 100;
const DOT_RADIUS = 3;
const SELECTED_DOT_RADIUS = 4;

const MetricBar = ({
  node,
  metric,
  maximum,
}: {
  node: PlanNode;
  metric: PlanMetric;
  maximum: number;
}) => {
  const value = planMetricValue(node, metric);

  const share =
    maximum > 0 && value !== undefined ? Math.min(1, value / maximum) : 0;

  let label = "—";

  if (value !== undefined) {
    label =
      metric === "self" || metric === "time"
        ? formatPlanMs(value)
        : formatCount(value);
  }

  return (
    <div className="flex items-center justify-end gap-3 font-mono text-xs tabular-nums">
      <span
        aria-hidden="true"
        className="h-2 w-20 overflow-hidden rounded-sm bg-muted"
      >
        <span
          className={cn(
            "block h-full w-(--plan-share) rounded-sm",
            share >= HOT_SHARE ? "bg-chart-4" : "bg-primary/60"
          )}
          style={{ "--plan-share": `${share * PERCENT}%` }}
        />
      </span>
      <span className="w-20 text-right">{label}</span>
    </div>
  );
};

const TopologyRail = ({
  continuations,
  expanded,
  selected,
}: {
  continuations: boolean[];
  expanded: boolean;
  selected: boolean;
}) => {
  const depth = continuations.length;
  const x = depth * LANE_WIDTH + LANE_WIDTH / 2;
  const center = ROW_HEIGHT / 2;

  const paths = continuations.flatMap((continues, index) =>
    continues
      ? [`M ${index * LANE_WIDTH + LANE_WIDTH / 2} 0 V ${ROW_HEIGHT}`]
      : []
  );

  if (depth > 0) {
    paths.push(
      `M ${x - LANE_WIDTH} 0 V ${center - LANE_WIDTH / 2} Q ${x - LANE_WIDTH} ${center} ${x - LANE_WIDTH / 2} ${center} H ${x}`
    );
  }

  if (expanded) {
    paths.push(`M ${x} ${center} V ${ROW_HEIGHT}`);
  }

  const width = (depth + 1) * LANE_WIDTH;

  return (
    <svg
      aria-hidden="true"
      className="shrink-0 overflow-visible text-border"
      height={ROW_HEIGHT}
      viewBox={`0 0 ${width} ${ROW_HEIGHT}`}
      width={width}
    >
      <path
        d={paths.join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle
        className={
          selected
            ? "fill-primary stroke-primary"
            : "fill-background stroke-muted-foreground"
        }
        cx={x}
        cy={center}
        r={selected ? SELECTED_DOT_RADIUS : DOT_RADIUS}
        strokeWidth="1.5"
      />
    </svg>
  );
};

interface PlanRowsProps {
  collapsed: ReadonlySet<string>;
  continuations: boolean[];
  maximum: number;
  metric: PlanMetric;
  node: PlanNode;
  onSelect: (node: PlanNode) => void;
  onToggle: (node: PlanNode) => void;
  selectedId: string;
}

const PlanRows = (props: PlanRowsProps) => {
  const {
    node,
    continuations,
    collapsed,
    selectedId,
    metric,
    maximum,
    onSelect,
    onToggle,
  } = props;

  const expanded = !collapsed.has(node.id) && node.children.length > 0;
  const title = planNodeTitle(node);

  const toggleNode = () => {
    onToggle(node);
  };

  const selectNode = () => {
    onSelect(node);
  };

  return (
    <>
      <tr
        className={cn(
          "border-b hover:bg-muted/30",
          node.id === selectedId && "bg-muted/70"
        )}
        data-plan-node={node.id}
      >
        <td className="py-0 pr-2 pl-4">
          <div className="flex min-w-64 items-center gap-1">
            <TopologyRail
              continuations={continuations}
              expanded={expanded}
              selected={node.id === selectedId}
            />
            {node.children.length > 0 ? (
              <Button
                aria-expanded={expanded}
                aria-label={`${expanded ? "Collapse" : "Expand"} ${title} branch`}
                className="shrink-0"
                onClick={toggleNode}
                presentation="muted"
                size="icon-xs"
                type="button"
                variant="ghost"
              >
                {expanded ? <ChevronDown /> : <ChevronRight />}
              </Button>
            ) : (
              <span className="w-6 shrink-0" />
            )}
            <Button
              aria-description={`Inspect ${title}`}
              aria-pressed={node.id === selectedId}
              className="h-auto min-w-0 justify-start"
              onClick={selectNode}
              presentation="sql-plan-node"
              type="button"
              variant="ghost"
            >
              <span className="flex min-w-0 flex-col items-start text-left">
                <span className="text-xs font-medium">{node.nodeType}</span>
                {isNonEmptyString(node.relationName) ? (
                  <span
                    className="max-w-64 truncate font-mono text-xs text-muted-foreground"
                    title={title}
                  >
                    {node.relationName}
                  </span>
                ) : null}
              </span>
            </Button>
          </div>
        </td>
        {[node.actualRows, node.planRows, node.actualLoops].map(
          (value, index) => (
            <td
              className="p-2 text-right font-mono text-xs text-muted-foreground tabular-nums"
              key={index.toString()}
            >
              {value === undefined ? "—" : formatCount(value)}
            </td>
          )
        )}
        <td className="py-2 pr-4 pl-2">
          <MetricBar maximum={maximum} metric={metric} node={node} />
        </td>
      </tr>
      {expanded
        ? node.children.map((child, index) => (
            <PlanRows
              key={child.id}
              {...props}
              continuations={[
                ...continuations,
                index < node.children.length - 1,
              ]}
              node={child}
            />
          ))
        : null}
    </>
  );
};

const OperatorTree = ({
  rows,
  tableRef,
}: {
  rows: Omit<PlanRowsProps, "continuations">;
  tableRef: RefObject<HTMLDivElement | null>;
}) => {
  const heading = METRICS.find((item) => item.value === rows.metric)?.heading;

  return (
    <div className="min-h-48 min-w-0 flex-1 overflow-auto" ref={tableRef}>
      <table
        aria-label="Execution plan"
        className="w-full min-w-2xl border-collapse text-xs"
      >
        <thead className="sticky top-0 z-10 bg-background">
          <tr className="border-b text-left">
            {["Operation", "Rows / loop", "Est. rows", "Loops", heading].map(
              (label, index) => (
                <th
                  className={cn(
                    "h-9 px-2 text-right font-medium whitespace-nowrap last:pr-4",
                    index === 0 && "w-full pl-4 text-left"
                  )}
                  key={label}
                  scope="col"
                >
                  {label}
                </th>
              )
            )}
          </tr>
        </thead>
        <tbody>
          <PlanRows {...rows} continuations={[]} />
        </tbody>
      </table>
    </div>
  );
};

export { OperatorTree };
