"use client";

import {
  Background,
  Controls,
  type Edge,
  Handle,
  MarkerType,
  MiniMap,
  type Node,
  type NodeProps,
  Panel,
  Position,
  ReactFlow,
  useReactFlow,
} from "@xyflow/react";
import { handleAsyncAction } from "@/lib/ui-action";
import { isNonEmptyString } from "@/lib/value-guards";
import "@xyflow/react/dist/style.css";
import { ExternalLink } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect } from "react";
import { Badge } from "@/components/querylane-ui/badge";
import type { VisualizationDirection } from "@/features/database-visualization/database-visualization-store";
import {
  FLOW_DIMENSIONS,
  type FlowCanvasDensity,
  type PositionedVisualizationNode,
  positionVisualizationNodes,
} from "@/features/database-visualization/flow-layout";
import type {
  VisualizationEdge,
  VisualizationNavigation,
  VisualizationNode,
  VisualizationNodeData,
} from "@/features/database-visualization/graph-model";
import { cn } from "@/lib/utils";

const MAX_LAYOUT_CACHE_ENTRIES = 100;

type ReactFlowControlsStyle = CSSProperties & {
  "--xy-controls-button-background-color": string;
  "--xy-controls-button-background-color-hover": string;
  "--xy-controls-button-border-color": string;
  "--xy-controls-button-color": string;
  "--xy-controls-button-color-hover": string;
};

interface FlowCanvasProps {
  actionPanel?: ReactNode | undefined;
  className?: string | undefined;
  density?: FlowCanvasDensity | undefined;
  direction: VisualizationDirection;
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
  onNavigate?: (navigation: VisualizationNavigation) => void;
  onSelectNode?: (nodeId: string) => void;
  selectedNodeId?: string | null | undefined;
}

interface FlowNodeData extends Record<string, unknown>, VisualizationNodeData {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  kind: VisualizationNode["kind"];
  selected: boolean;
}

type FlowNode = Node<FlowNodeData, "visualization">;

interface GraphLayout {
  ariaLabels: string[];
  flowEdges: Edge[];
  positionedNodes: PositionedVisualizationNode[];
  viewportKey: string;
}

const layoutIdentityCache = new WeakMap<object, string>();
const graphLayoutCache = new Map<string, GraphLayout>();
let nextLayoutIdentity = 0;

const EDGE_LABEL_BACKGROUND_OPACITY = 0.92;
const EDGE_LABEL_BORDER_RADIUS = 6;
const EDGE_LABEL_FONT_SIZE = 11;
const EDGE_LABEL_PADDING_X = 6;
const EDGE_LABEL_PADDING_Y = 3;
const EDGE_LABEL_PADDING: [number, number] = [
  EDGE_LABEL_PADDING_X,
  EDGE_LABEL_PADDING_Y,
];
const EDGE_LABEL_BG_STYLE = {
  fill: "var(--background)",
  fillOpacity: EDGE_LABEL_BACKGROUND_OPACITY,
};
const EDGE_LABEL_STYLE = {
  fill: "var(--foreground)",
  fontSize: EDGE_LABEL_FONT_SIZE,
};
const EDGE_MARKER_END = {
  type: MarkerType.ArrowClosed,
};
const FIT_VIEW_DURATION_MS = 180;
const FIT_VIEW_PADDING = 0.18;
const FLOW_MIN_ZOOM = {
  compact: 0.04,
  default: 0.08,
} satisfies Record<FlowCanvasDensity, number>;

const REACT_FLOW_CONTROLS_STYLE = {
  "--xy-controls-button-background-color": "var(--card)",
  "--xy-controls-button-background-color-hover": "var(--accent)",
  "--xy-controls-button-border-color": "var(--border)",
  "--xy-controls-button-color": "var(--foreground)",
  "--xy-controls-button-color-hover": "var(--accent-foreground)",
} satisfies ReactFlowControlsStyle;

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

function flowSourcePosition(direction: VisualizationDirection): Position {
  return direction === "LR" ? Position.Right : Position.Bottom;
}

function flowTargetPosition(direction: VisualizationDirection): Position {
  return direction === "LR" ? Position.Left : Position.Top;
}

function layoutIdentityKey(value: object): string {
  const cached = layoutIdentityCache.get(value);
  if (isNonEmptyString(cached)) {
    return cached;
  }
  nextLayoutIdentity += 1;
  const nextKey = String(nextLayoutIdentity);
  layoutIdentityCache.set(value, nextKey);
  return nextKey;
}

function rememberGraphLayout(key: string, value: GraphLayout): GraphLayout {
  if (graphLayoutCache.size >= MAX_LAYOUT_CACHE_ENTRIES) {
    const oldestKey = graphLayoutCache.keys().next().value;
    if (oldestKey !== undefined) {
      graphLayoutCache.delete(oldestKey);
    }
  }
  graphLayoutCache.set(key, value);
  return value;
}

function flowDimensions(density: FlowCanvasDensity) {
  return FLOW_DIMENSIONS[density];
}

function flowNodeClass({
  density,
  kind,
  selected,
}: {
  density: FlowCanvasDensity;
  kind: VisualizationNode["kind"];
  selected: boolean;
}) {
  return cn(
    "border bg-card text-card-foreground shadow-sm transition-colors",
    density === "compact"
      ? "w-[176px] rounded-lg p-2"
      : "w-[260px] rounded-xl p-3",
    selected && "ring-2 ring-primary ring-offset-2 ring-offset-background",
    NODE_KIND_CLASS[kind]
  );
}

function VisualizationGraphNode({ data }: NodeProps<FlowNode>) {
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
}

const NODE_TYPES = {
  visualization: VisualizationGraphNode,
};

function flowViewportKey({
  density,
  direction,
  edges,
  nodes,
}: {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
}) {
  return [
    density,
    direction,
    nodes.map((node) => node.id).join("|"),
    edges.map((edge) => edge.id).join("|"),
  ].join(":");
}

function AutoFitView() {
  const { fitView } = useReactFlow();
  useEffect(
    function fitGraphAfterLayoutChanges() {
      handleAsyncAction(() =>
        fitView({
          duration: FIT_VIEW_DURATION_MS,
          padding: FIT_VIEW_PADDING,
        })
      )();
    },
    [fitView]
  );
  return null;
}

function buildFlowEdges(edges: readonly VisualizationEdge[]): Edge[] {
  return edges.map((edge) => {
    const accessibleLabel = edge.description ?? edge.label;
    const flowEdge: Edge = {
      animated: edge.id.startsWith("fk:") || edge.label === "owns",
      data: { description: edge.description },
      id: edge.id,
      labelBgBorderRadius: EDGE_LABEL_BORDER_RADIUS,
      labelBgPadding: EDGE_LABEL_PADDING,
      labelBgStyle: EDGE_LABEL_BG_STYLE,
      labelStyle: EDGE_LABEL_STYLE,
      markerEnd: EDGE_MARKER_END,
      source: edge.source,
      target: edge.target,
      type: "step",
    };
    if (isNonEmptyString(accessibleLabel)) {
      flowEdge.ariaLabel = accessibleLabel;
    }
    if (isNonEmptyString(edge.label)) {
      flowEdge.label = edge.label;
    }
    return flowEdge;
  });
}

function computeGraphLayout({
  direction,
  density,
  edges,
  nodes,
}: {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
}): GraphLayout {
  const cacheKey = `${density}:${direction}:${layoutIdentityKey(nodes)}:${layoutIdentityKey(edges)}`;
  const cached = graphLayoutCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const positionedNodes = positionVisualizationNodes({
    density,
    direction,
    edges,
    nodes,
  });
  const ariaLabels = positionedNodes.map(({ node }) => flowNodeAriaLabel(node));
  const flowEdges = buildFlowEdges(edges);
  const viewportKey = flowViewportKey({ density, direction, edges, nodes });
  return rememberGraphLayout(cacheKey, {
    ariaLabels,
    flowEdges,
    positionedNodes,
    viewportKey,
  });
}

function layoutGraph({
  direction,
  density,
  edges,
  nodes,
  selectedNodeId,
}: {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
  selectedNodeId: string | null | undefined;
}) {
  const { ariaLabels, flowEdges, positionedNodes, viewportKey } =
    computeGraphLayout({
      density,
      direction,
      edges,
      nodes,
    });
  const sourcePosition = flowSourcePosition(direction);
  const targetPosition = flowTargetPosition(direction);
  const flowNodes: FlowNode[] = positionedNodes.map(
    ({ node, position }, index) => ({
      ariaLabel: ariaLabels[index] ?? flowNodeAriaLabel(node),
      data: {
        ...node.data,
        density,
        direction,
        kind: node.kind,
        selected: selectedNodeId === node.id,
      },
      id: node.id,
      position: { ...position },
      sourcePosition,
      targetPosition,
      type: "visualization",
    })
  );
  return { flowEdges, flowNodes, viewportKey };
}

function flowNodeAriaLabel(node: VisualizationNode): string {
  const kindLabel = `${node.kind} node`;
  const { subtitle, title } = node.data;
  if (isNonEmptyString(title) && isNonEmptyString(subtitle)) {
    return `${title}, ${subtitle}, ${kindLabel}`;
  }
  if (isNonEmptyString(title)) {
    return `${title}, ${kindLabel}`;
  }
  if (isNonEmptyString(subtitle)) {
    return `${subtitle}, ${kindLabel}`;
  }
  return kindLabel;
}

function FlowCanvas({
  actionPanel,
  className,
  density = "default",
  direction,
  edges,
  nodes,
  onNavigate,
  onSelectNode,
  selectedNodeId,
}: FlowCanvasProps) {
  const { flowEdges, flowNodes, viewportKey } = layoutGraph({
    density,
    direction,
    edges,
    nodes,
    selectedNodeId,
  });

  function handleNodeClick(_: React.MouseEvent, node: FlowNode) {
    onSelectNode?.(node.id);
    if (node.data.navigation) {
      onNavigate?.(node.data.navigation);
    }
  }

  return (
    <div
      className={cn(
        "h-[min(72dvh,760px)] min-h-[520px] overflow-hidden rounded-xl border bg-background",
        className
      )}
    >
      <ReactFlow<FlowNode>
        edges={flowEdges}
        fitView={true}
        minZoom={FLOW_MIN_ZOOM[density]}
        nodes={flowNodes}
        nodeTypes={NODE_TYPES}
        onNodeClick={handleNodeClick}
      >
        <AutoFitView key={viewportKey} />
        {Boolean(actionPanel) ? (
          <Panel
            className="nodrag nopan rounded-lg border bg-popover/95 p-2 text-popover-foreground shadow-lg backdrop-blur supports-[backdrop-filter]:bg-popover/85"
            position="top-right"
          >
            {actionPanel}
          </Panel>
        ) : null}
        <Background />
        <MiniMap
          ariaLabel="Canvas minimap"
          bgColor="var(--card)"
          className="overflow-hidden rounded-lg border border-border shadow-md"
          maskColor="color-mix(in oklab, var(--muted) 72%, transparent)"
          nodeColor="var(--primary)"
          nodeStrokeColor="var(--border)"
          pannable={true}
          position="bottom-left"
          zoomable={true}
        />
        <Controls
          className="border border-border bg-card text-foreground shadow-md"
          style={REACT_FLOW_CONTROLS_STYLE}
        />
      </ReactFlow>
    </div>
  );
}

export { FlowCanvas };
