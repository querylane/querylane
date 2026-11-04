import type { VisualizationDirection } from "@/features/database-visualization/database-visualization-store";
import type {
  VisualizationEdge,
  VisualizationNode,
} from "@/features/database-visualization/graph-model";

type FlowCanvasDensity = "compact" | "default";

interface FlowDimensionSpec {
  baseNodeHeight: number;
  lineHeight: number;
  maxVisibleLines: number;
  nodesep: number;
  nodeWidth: number;
  ranksep: number;
}

interface PositionedVisualizationNode {
  node: VisualizationNode;
  position: { x: number; y: number };
}

interface IndexedLayoutGraph {
  hasUniqueIds: boolean;
  incomingCounts: Int32Array;
  incomingOrder: Int32Array;
  orderById: Map<string, number>;
  outgoing: Map<number, number[]>;
  ranks: Int32Array;
}

interface RankedLayoutGroups {
  inputOrders: Int32Array;
  kindOrders: Int32Array;
  parentOrders: Int32Array;
  rankBuckets: number[][];
}

const FIRST_RANK = 0;
const UNSET_INCOMING_ORDER = -1;

const FLOW_DIMENSIONS = {
  compact: {
    baseNodeHeight: 70,
    lineHeight: 16,
    maxVisibleLines: 2,
    nodesep: 72,
    nodeWidth: 176,
    ranksep: 132,
  },
  default: {
    baseNodeHeight: 112,
    lineHeight: 22,
    maxVisibleLines: 8,
    nodesep: 64,
    nodeWidth: 260,
    ranksep: 128,
  },
} satisfies Record<FlowCanvasDensity, FlowDimensionSpec>;

const NODE_KIND_LAYOUT_ORDER = {
  capability: 14,
  column: 7,
  constraint: 9,
  database: 0,
  default: 13,
  index: 10,
  key: 8,
  object: 5,
  policy: 11,
  public: 6,
  role: 2,
  schema: 1,
  table: 3,
  trigger: 12,
  view: 4,
} satisfies Record<VisualizationNode["kind"], number>;

function nodeHeight(
  node: VisualizationNode,
  dimensions: FlowDimensionSpec
): number {
  return (
    dimensions.baseNodeHeight +
    Math.min(node.data.lines.length, dimensions.maxVisibleLines) *
      dimensions.lineHeight
  );
}

function indexNodeOrder(
  nodes: readonly VisualizationNode[]
): Map<string, number> {
  const orderById = new Map<string, number>();
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (node) {
      orderById.set(node.id, index);
    }
  }
  return orderById;
}

function recordOutgoingEdge(
  outgoing: Map<number, number[]>,
  sourceIndex: number,
  targetIndex: number
) {
  const targets = outgoing.get(sourceIndex);
  if (targets) {
    targets.push(targetIndex);
  } else {
    outgoing.set(sourceIndex, [targetIndex]);
  }
}

function recordIncomingOrder(
  incomingOrder: Int32Array,
  sourceIndex: number,
  targetIndex: number
) {
  const current = incomingOrder[targetIndex] ?? UNSET_INCOMING_ORDER;
  if (current === UNSET_INCOMING_ORDER || sourceIndex < current) {
    incomingOrder[targetIndex] = sourceIndex;
  }
}

function indexLayoutGraph({
  edges,
  nodes,
}: {
  edges: readonly VisualizationEdge[];
  nodes: readonly VisualizationNode[];
}): IndexedLayoutGraph {
  const nodeCount = nodes.length;
  const orderById = indexNodeOrder(nodes);
  const incomingCounts = new Int32Array(nodeCount);
  const ranks = new Int32Array(nodeCount);
  const incomingOrder = new Int32Array(nodeCount);
  incomingOrder.fill(UNSET_INCOMING_ORDER);
  const outgoing = new Map<number, number[]>();

  for (const edge of edges) {
    const sourceIndex = orderById.get(edge.source);
    if (sourceIndex === undefined) {
      continue;
    }
    const targetIndex = orderById.get(edge.target);
    if (targetIndex === undefined) {
      continue;
    }
    recordOutgoingEdge(outgoing, sourceIndex, targetIndex);
    incomingCounts[targetIndex] = (incomingCounts[targetIndex] ?? 0) + 1;
    recordIncomingOrder(incomingOrder, sourceIndex, targetIndex);
  }

  return {
    hasUniqueIds: orderById.size === nodeCount,
    incomingCounts,
    incomingOrder,
    orderById,
    outgoing,
    ranks,
  };
}

function initialRankQueue({
  graph,
  nodes,
}: {
  graph: IndexedLayoutGraph;
  nodes: readonly VisualizationNode[];
}): number[] {
  const { hasUniqueIds, incomingCounts, orderById } = graph;
  const queue: number[] = [];

  if (hasUniqueIds) {
    for (let index = 0; index < nodes.length; index += 1) {
      if (incomingCounts[index] === 0) {
        queue.push(index);
      }
    }
    return queue;
  }

  for (const node of nodes) {
    const nodeIndex = orderById.get(node.id);
    if (nodeIndex !== undefined && incomingCounts[nodeIndex] === 0) {
      queue.push(nodeIndex);
    }
  }
  return queue;
}

function applyOutgoingRanks({
  graph,
  maxRank,
  queue,
  sourceIndex,
}: {
  graph: IndexedLayoutGraph;
  maxRank: number;
  queue: number[];
  sourceIndex: number;
}): number {
  const targets = graph.outgoing.get(sourceIndex);
  if (!targets) {
    return maxRank;
  }
  let updatedMaxRank = maxRank;
  for (const targetIndex of targets) {
    // Recompute from sourceIndex inside the loop so a self-loop updating
    // sourceIndex's own rank is visible to subsequent outgoing targets,
    // matching the original per-edge rank propagation exactly.
    const nextRank = (graph.ranks[sourceIndex] ?? FIRST_RANK) + 1;
    if (nextRank > (graph.ranks[targetIndex] ?? FIRST_RANK)) {
      graph.ranks[targetIndex] = nextRank;
      updatedMaxRank = Math.max(updatedMaxRank, nextRank);
    }
    const remaining = (graph.incomingCounts[targetIndex] ?? 1) - 1;
    graph.incomingCounts[targetIndex] = remaining;
    if (remaining === 0) {
      queue.push(targetIndex);
    }
  }
  return updatedMaxRank;
}

function applyAcyclicRanks({
  graph,
  nodes,
}: {
  graph: IndexedLayoutGraph;
  nodes: readonly VisualizationNode[];
}): number {
  const queue = initialRankQueue({ graph, nodes });
  let maxRank = FIRST_RANK;

  for (const sourceIndex of queue) {
    maxRank = applyOutgoingRanks({ graph, maxRank, queue, sourceIndex });
  }

  return maxRank;
}

function groupNodesByRank({
  graph,
  maxRank,
  nodes,
}: {
  graph: IndexedLayoutGraph;
  maxRank: number;
  nodes: readonly VisualizationNode[];
}): RankedLayoutGroups {
  const nodeCount = nodes.length;
  const { hasUniqueIds, incomingOrder, orderById, ranks } = graph;
  const rankBuckets: number[][] = Array.from({ length: maxRank + 1 }, () => []);
  const parentOrders = new Int32Array(nodeCount);
  const kindOrders = new Int32Array(nodeCount);
  const inputOrders = new Int32Array(nodeCount);

  for (let index = 0; index < nodeCount; index += 1) {
    const node = nodes[index];
    if (!node) {
      continue;
    }
    const canonicalIndex = hasUniqueIds
      ? index
      : (orderById.get(node.id) ?? index);
    const rank = ranks[canonicalIndex] ?? FIRST_RANK;
    rankBuckets[rank]?.push(index);
    const incoming = incomingOrder[canonicalIndex] ?? UNSET_INCOMING_ORDER;
    parentOrders[index] =
      incoming === UNSET_INCOMING_ORDER ? canonicalIndex : incoming;
    kindOrders[index] = NODE_KIND_LAYOUT_ORDER[node.kind];
    inputOrders[index] = canonicalIndex;
  }

  return { inputOrders, kindOrders, parentOrders, rankBuckets };
}

function appendHorizontalRankNodes({
  dimensions,
  nodes,
  positionedNodes,
  rankIndices,
  rankOffset,
}: {
  dimensions: FlowDimensionSpec;
  nodes: readonly VisualizationNode[];
  positionedNodes: PositionedVisualizationNode[];
  rankIndices: readonly number[];
  rankOffset: number;
}): number {
  let crossAxisSpan = Math.max(0, rankIndices.length - 1) * dimensions.nodesep;
  for (const nodeIndex of rankIndices) {
    const node = nodes[nodeIndex];
    if (node) {
      crossAxisSpan += nodeHeight(node, dimensions);
    }
  }
  let crossAxisCursor = -crossAxisSpan / 2;
  for (const nodeIndex of rankIndices) {
    const node = nodes[nodeIndex];
    if (!node) {
      continue;
    }
    const height = nodeHeight(node, dimensions);
    positionedNodes.push({
      node,
      position: { x: rankOffset, y: crossAxisCursor },
    });
    crossAxisCursor += height + dimensions.nodesep;
  }
  return dimensions.nodeWidth;
}

function appendVerticalRankNodes({
  dimensions,
  nodes,
  positionedNodes,
  rankIndices,
  rankOffset,
}: {
  dimensions: FlowDimensionSpec;
  nodes: readonly VisualizationNode[];
  positionedNodes: PositionedVisualizationNode[];
  rankIndices: readonly number[];
  rankOffset: number;
}): number {
  const crossAxisSpan =
    rankIndices.length * dimensions.nodeWidth +
    Math.max(0, rankIndices.length - 1) * dimensions.nodesep;
  let crossAxisCursor = -crossAxisSpan / 2;
  let maxNodeHeight = 0;
  for (const nodeIndex of rankIndices) {
    const node = nodes[nodeIndex];
    if (!node) {
      continue;
    }
    maxNodeHeight = Math.max(maxNodeHeight, nodeHeight(node, dimensions));
    positionedNodes.push({
      node,
      position: { x: crossAxisCursor, y: rankOffset },
    });
    crossAxisCursor += dimensions.nodeWidth + dimensions.nodesep;
  }
  return maxNodeHeight;
}

function positionVisualizationNodes({
  density,
  direction,
  edges,
  nodes,
}: {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  edges: readonly VisualizationEdge[];
  nodes: readonly VisualizationNode[];
}): PositionedVisualizationNode[] {
  if (nodes.length === 0) {
    return [];
  }

  const dimensions = FLOW_DIMENSIONS[density];
  const graph = indexLayoutGraph({ edges, nodes });
  const maxRank = applyAcyclicRanks({ graph, nodes });
  const { inputOrders, kindOrders, parentOrders, rankBuckets } =
    groupNodesByRank({ graph, maxRank, nodes });
  const positionedNodes: PositionedVisualizationNode[] = [];
  let rankOffset = 0;

  for (const rankIndices of rankBuckets) {
    if (rankIndices.length === 0) {
      continue;
    }
    if (rankIndices.length > 1) {
      rankIndices.sort(
        (left, right) =>
          (parentOrders[left] ?? 0) - (parentOrders[right] ?? 0) ||
          (kindOrders[left] ?? 0) - (kindOrders[right] ?? 0) ||
          (inputOrders[left] ?? 0) - (inputOrders[right] ?? 0)
      );
    }
    const rankSize =
      direction === "LR"
        ? appendHorizontalRankNodes({
            dimensions,
            nodes,
            positionedNodes,
            rankIndices,
            rankOffset,
          })
        : appendVerticalRankNodes({
            dimensions,
            nodes,
            positionedNodes,
            rankIndices,
            rankOffset,
          });
    rankOffset += rankSize + dimensions.ranksep;
  }

  return positionedNodes;
}

export {
  FLOW_DIMENSIONS,
  type FlowCanvasDensity,
  type PositionedVisualizationNode,
  positionVisualizationNodes,
};
