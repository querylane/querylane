"use client";

import {
  Background,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  useReactFlow,
} from "@xyflow/react";
import { handleAsyncAction } from "@/lib/ui-action";
import "@xyflow/react/dist/style.css";
import { cn } from "cn";
import type { CSSProperties, ReactElement } from "react";
import { useEffect } from "react";
import type { VisualizationDirection } from "./database-visualization-store";
import type { FlowCanvasDensity } from "./flow/geometry";
import { VisualizationGraphNode } from "./flow/node";
import type { FlowNode } from "./flow/react-flow-graph";
import { createFlowGraph } from "./flow/react-flow-graph";
import type {
  VisualizationEdge,
  VisualizationNavigation,
  VisualizationNode,
} from "./graph-model";

type ReactFlowControlsStyle = CSSProperties & {
  "--xy-controls-button-background-color": string;
  "--xy-controls-button-background-color-hover": string;
  "--xy-controls-button-border-color": string;
  "--xy-controls-button-color": string;
  "--xy-controls-button-color-hover": string;
};

interface FlowCanvasProps {
  actionPanel?: ReactElement | undefined;
  className?: string | undefined;
  density?: FlowCanvasDensity | undefined;
  direction: VisualizationDirection;
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
  onNavigate?: (navigation: VisualizationNavigation) => void;
  onSelectNode?: (nodeId: string) => void;
  selectedNodeId?: string | null | undefined;
}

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

const NODE_TYPES = {
  visualization: VisualizationGraphNode,
};

const flowViewportKey = ({
  density,
  direction,
  edges,
  nodes,
}: {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
}) =>
  [
    density,
    direction,
    nodes.map((node) => node.id).join("|"),
    edges.map((edge) => edge.id).join("|"),
  ].join(":");

const AutoFitView = () => {
  const { fitView } = useReactFlow();

  const fitGraphAfterLayoutChanges = function fitGraphAfterLayoutChanges() {
    handleAsyncAction(
      async () =>
        await fitView({
          duration: FIT_VIEW_DURATION_MS,
          padding: FIT_VIEW_PADDING,
        })
    )();
  };

  useEffect(fitGraphAfterLayoutChanges, [fitView]);

  return null;
};

const FlowCanvas = ({
  actionPanel,
  className,
  density = "default",
  direction,
  edges,
  nodes,
  onNavigate,
  onSelectNode,
  selectedNodeId,
}: FlowCanvasProps) => {
  const viewportKey = flowViewportKey({ density, direction, edges, nodes });

  const { flowEdges, flowNodes } = createFlowGraph({
    density,
    direction,
    edges,
    nodes,
    selectedNodeId,
  });

  const handleNodeClick = (_: React.MouseEvent, node: FlowNode) => {
    onSelectNode?.(node.id);

    if (node.data.navigation) {
      onNavigate?.(node.data.navigation);
    }
  };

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
        {actionPanel ? (
          <Panel
            className="rounded-lg border bg-popover/95 p-2 text-popover-foreground shadow-lg backdrop-blur supports-[backdrop-filter]:bg-popover/85"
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
};

export { FlowCanvas };
