import { type Edge, MarkerType, type Node, Position } from "@xyflow/react";
import { isNonEmptyString } from "@/lib/value-guards";
import type { VisualizationDirection } from "../database-visualization-store";
import type {
  VisualizationEdge,
  VisualizationNode,
  VisualizationNodeData,
} from "../graph-model";
import type { FlowCanvasDensity } from "./geometry";
import { positionNodes } from "./layout";

const MAX_LAYOUT_CACHE_ENTRIES = 100;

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

function flowSourcePosition(direction: VisualizationDirection) {
  return direction === "LR" ? Position.Right : Position.Bottom;
}

function flowTargetPosition(direction: VisualizationDirection) {
  return direction === "LR" ? Position.Left : Position.Top;
}

function layoutIdentityKey(value: object) {
  const cached = layoutIdentityCache.get(value);

  if (isNonEmptyString(cached)) {
    return cached;
  }

  nextLayoutIdentity += 1;

  const nextKey = String(nextLayoutIdentity);

  layoutIdentityCache.set(value, nextKey);

  return nextKey;
}

function rememberGraphLayout(key: string, value: GraphLayout) {
  if (graphLayoutCache.size >= MAX_LAYOUT_CACHE_ENTRIES) {
    const oldestKey = graphLayoutCache.keys().next().value;

    if (oldestKey !== undefined) {
      graphLayoutCache.delete(oldestKey);
    }
  }

  graphLayoutCache.set(key, value);

  return value;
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
}) {
  const cacheKey = `${density}:${direction}:${layoutIdentityKey(nodes)}:${layoutIdentityKey(edges)}`;
  const cached = graphLayoutCache.get(cacheKey);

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

  return rememberGraphLayout(cacheKey, { flowEdges, positionedNodes });
}

function createFlowGraph({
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
}

function flowNodeAriaLabel(node: VisualizationNode) {
  return [node.data.title, node.data.subtitle, `${node.kind} node`]
    .filter(Boolean)
    .join(", ");
}

export type { FlowNode };

export { createFlowGraph, flowSourcePosition, flowTargetPosition };
