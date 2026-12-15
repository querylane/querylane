import type { NodeProps } from "@xyflow/react";
import { Handle } from "@xyflow/react";
import { cn } from "cn";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/querylane/content/badge";
import { isNonEmptyString } from "@/lib/value-guards";
import type { VisualizationNode } from "../graph-model";
import type { FlowCanvasDensity } from "./geometry";
import { flowDimensions } from "./geometry";
import type { FlowNode } from "./react-flow-graph";
import { flowSourcePosition, flowTargetPosition } from "./react-flow-graph";

const NODE_KIND_CLASS = {
  capability: "border-negative-500/35 bg-negative-500/5",
  column: "border-indigo-500/35 bg-indigo-500/5",
  constraint: "border-warning-500/35 bg-warning-500/5",
  database: "border-primary/40 bg-primary/5",
  default: "border-warning-500/35 bg-warning-500/5",
  index: "border-lime-500/35 bg-lime-500/5",
  key: "border-orange-500/35 bg-orange-500/5",
  object: "border-slate-500/35",
  policy: "border-negative-500/35 bg-negative-500/5",
  public: "border-reference-500/35 bg-reference-500/5",
  role: "border-permission-500/35 bg-permission-500/5",
  schema: "border-info-500/35 bg-info-500/5",
  table: "border-positive-500/35 bg-positive-500/5",
  trigger: "border-fuchsia-500/35 bg-fuchsia-500/5",
  view: "border-cyan-500/35 bg-cyan-500/5",
} satisfies Record<VisualizationNode["kind"], string>;

const flowNodeClass = ({
  density,
  kind,
  selected,
}: {
  density: FlowCanvasDensity;
  kind: VisualizationNode["kind"];
  selected: boolean;
}) =>
  cn(
    "border bg-card text-card-foreground shadow-sm transition-colors",
    density === "compact"
      ? "w-[176px] rounded-lg p-2"
      : "w-[260px] rounded-xl p-3",
    selected && "ring-2 ring-primary ring-offset-2 ring-offset-background",
    NODE_KIND_CLASS[kind]
  );

const VisualizationGraphNode = ({ data }: NodeProps<FlowNode>) => {
  const { maxVisibleLines } = flowDimensions(data.density);
  const extraCount = Math.max(0, data.lines.length - maxVisibleLines);
  const visibleLines = data.lines.slice(0, maxVisibleLines);
  const sourcePosition = flowSourcePosition(data.direction);
  const targetPosition = flowTargetPosition(data.direction);

  return (
    <div
      className={flowNodeClass({
        density: data.density,
        kind: data.kind,
        selected: data.selected,
      })}
    >
      <Handle className="opacity-0" position={targetPosition} type="target" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {isNonEmptyString(data.subtitle) ? (
            <p
              className={cn(
                "truncate tracking-wider text-muted-foreground uppercase",
                data.density === "compact"
                  ? "text-(length:--text-micro)"
                  : "text-(length:--text-label-sm)"
              )}
            >
              {data.subtitle}
            </p>
          ) : null}
          <h3
            className={cn(
              "truncate font-mono font-semibold",
              data.density === "compact" ? "text-xs" : "text-sm"
            )}
            title={data.title}
          >
            {data.title}
          </h3>
        </div>
        {data.navigation ? (
          <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
        ) : null}
      </div>
      {data.badges.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {data.badges.map((badge) => (
            <Badge
              className={data.density === "compact" ? "h-4" : "h-5"}
              key={badge}
              presentation={
                data.density === "compact" ? "map-compact" : "map-default"
              }
              variant="secondary"
            >
              {badge}
            </Badge>
          ))}
        </div>
      ) : null}
      {visibleLines.length > 0 ? (
        <div className="mt-2 space-y-1">
          {visibleLines.map((line) => (
            <p
              className={cn(
                "truncate font-mono text-muted-foreground",
                data.density === "compact"
                  ? "text-(length:--text-micro)"
                  : "text-(length:--text-label-sm)"
              )}
              key={line}
              title={line}
            >
              {line}
            </p>
          ))}
          {extraCount > 0 ? (
            <p className="text-(length:--text-label-sm) text-muted-foreground">
              +{extraCount} more
            </p>
          ) : null}
        </div>
      ) : null}
      <Handle className="opacity-0" position={sourcePosition} type="source" />
    </div>
  );
};

export { VisualizationGraphNode };
