import type { Edge, Node } from "@xyflow/react";
import { MarkerType, Position } from "@xyflow/react";
import { isNonEmptyString } from "@/lib/value-guards";
import type { VisualizationDirection } from "../database-visualization-store";
import type {
  VisualizationEdge,
  VisualizationNode,
  VisualizationNodeData,
} from "../graph-model";
import type { FlowCanvasDensity } from "./geometry";
import { positionNodes } from "./layout";

interface FlowNodeData extends Record<string, unknown>, VisualizationNodeData {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  kind: VisualizationNode["kind"];
  selected: boolean;
}

type FlowNode = Node<FlowNodeData, "visualization">;

interface GraphLayout {
  flowEdges: Edge[];
  positionedNodes: ReturnType<typeof positionNodes>;
}

type LayoutVariants = Map<string, GraphLayout>;

const graphLayoutCache = new WeakMap<
  VisualizationNode[],
  WeakMap<VisualizationEdge[], LayoutVariants>
>();

const EDGE_LABEL_BACKGROUND_OPACITY = 0.92;
const EDGE_LABEL_BORDER_RADIUS = 6;
const EDGE_LABEL_FONT_SIZE = 11;
const EDGE_LABEL_PADDING_X = 6;
const EDGE_LABEL_PADDING_Y = 3;

const EDGE_LABEL_PADDING: [number, number] = [
  EDGE_LABEL_PADDING_X,
  EDGE_LABEL_PADDING_Y,
];

const flowSourcePosition = (direction: VisualizationDirection) =>
  direction === "LR" ? Position.Right : Position.Bottom;

const flowTargetPosition = (direction: VisualizationDirection) =>
  direction === "LR" ? Position.Left : Position.Top;

const layoutsFor = (nodes: VisualizationNode[], edges: VisualizationEdge[]) => {
  let byEdges = graphLayoutCache.get(nodes);

  if (!byEdges) {
    byEdges = new WeakMap<VisualizationEdge[], LayoutVariants>();

    graphLayoutCache.set(nodes, byEdges);
  }

  let layouts = byEdges.get(edges);

  if (!layouts) {
    layouts = new Map<string, GraphLayout>();

    byEdges.set(edges, layouts);
  }

  return layouts;
};

const computeGraphLayout = ({
  direction,
  density,
  edges,
  nodes,
}: {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
}) => {
  const layouts = layoutsFor(nodes, edges);
  const cacheKey = `${density}:${direction}`;
  const cached = layouts.get(cacheKey);

  if (cached) {
    return cached;
  }

  const positionedNodes = positionNodes({ density, direction, edges, nodes });

  const flowEdges: Edge[] = edges.map((edge) => {
    const accessibleLabel = edge.description ?? edge.label;

    return {
      animated: edge.id.startsWith("fk:") || edge.label === "owns",
      data: { description: edge.description },
      id: edge.id,
      labelBgBorderRadius: EDGE_LABEL_BORDER_RADIUS,
      labelBgPadding: EDGE_LABEL_PADDING,
      labelBgStyle: {
        fill: "var(--background)",
        fillOpacity: EDGE_LABEL_BACKGROUND_OPACITY,
      },
      labelStyle: {
        fill: "var(--foreground)",
        fontSize: EDGE_LABEL_FONT_SIZE,
      },
      markerEnd: { type: MarkerType.ArrowClosed },
      source: edge.source,
      target: edge.target,
      type: "step",
      ...(isNonEmptyString(accessibleLabel)
        ? { ariaLabel: accessibleLabel }
        : {}),
      ...(isNonEmptyString(edge.label) ? { label: edge.label } : {}),
    };
  });

  const layout = { flowEdges, positionedNodes };

  layouts.set(cacheKey, layout);

  return layout;
};

const createFlowGraph = ({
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
}) => {
  const { flowEdges, positionedNodes } = computeGraphLayout({
    density,
    direction,
    edges,
    nodes,
  });

  const flowNodes: FlowNode[] = positionedNodes.map(({ node, position }) => ({
    ariaLabel: flowNodeAriaLabel(node),
    data: {
      ...node.data,
      density,
      direction,
      kind: node.kind,
      selected: selectedNodeId === node.id,
    },
    id: node.id,
    position: { ...position },
    sourcePosition: flowSourcePosition(direction),
    targetPosition: flowTargetPosition(direction),
    type: "visualization",
  }));

  return { flowEdges, flowNodes };
};

const flowNodeAriaLabel = (node: VisualizationNode) =>
  [node.data.title, node.data.subtitle, `${node.kind} node`]
    .filter(Boolean)
    .join(", ");

export type { FlowNode };

export { createFlowGraph, flowSourcePosition, flowTargetPosition };
