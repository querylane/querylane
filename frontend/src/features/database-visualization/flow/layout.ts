import type { VisualizationDirection } from "../database-visualization-store";
import type { VisualizationEdge, VisualizationNode } from "../graph-model";
import { type FlowCanvasDensity, flowDimensions, nodeHeight } from "./geometry";

interface PositionedVisualizationNode {
  node: VisualizationNode;
  position: { x: number; y: number };
}

interface RankGraph {
  incomingCounts: Map<string, number>;
  outgoing: Map<string, string[]>;
  ranks: Map<string, number>;
}

const FIRST_RANK = 0;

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

function childRank(ranks: Map<string, number>, source: string, target: string) {
  return Math.max(
    ranks.get(target) ?? FIRST_RANK,
    (ranks.get(source) ?? 0) + 1
  );
}

function createRankGraph({
  edges,
  nodes,
}: {
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
}) {
  const nodeIds = new Set(nodes.map((node) => node.id));
  const incomingCounts = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  const ranks = new Map<string, number>();

  for (const node of nodes) {
    incomingCounts.set(node.id, 0);

    outgoing.set(node.id, []);

    ranks.set(node.id, FIRST_RANK);
  }

  for (const edge of edges) {
    if (!(nodeIds.has(edge.source) && nodeIds.has(edge.target))) {
      continue;
    }

    outgoing.get(edge.source)?.push(edge.target);

    incomingCounts.set(edge.target, (incomingCounts.get(edge.target) ?? 0) + 1);
  }

  return { incomingCounts, outgoing, ranks } satisfies RankGraph;
}

function applyAcyclicRanks({
  incomingCounts,
  nodes,
  outgoing,
  ranks,
}: {
  incomingCounts: Map<string, number>;
  nodes: VisualizationNode[];
  outgoing: Map<string, string[]>;
  ranks: Map<string, number>;
}) {
  const queue: string[] = [];

  for (const node of nodes) {
    if ((incomingCounts.get(node.id) ?? 0) === 0) {
      queue.push(node.id);
    }
  }

  for (const source of queue) {
    applyOutgoingRanks({ incomingCounts, outgoing, queue, ranks, source });
  }
}

function applyOutgoingRanks({
  incomingCounts,
  outgoing,
  queue,
  ranks,
  source,
}: {
  incomingCounts: Map<string, number>;
  outgoing: Map<string, string[]>;
  queue: string[];
  ranks: Map<string, number>;
  source: string;
}) {
  const targets = outgoing.get(source) ?? [];

  for (const target of targets) {
    ranks.set(target, childRank(ranks, source, target));

    incomingCounts.set(target, (incomingCounts.get(target) ?? 1) - 1);

    if ((incomingCounts.get(target) ?? 0) === 0) {
      queue.push(target);
    }
  }
}

function computeNodeRanks({
  edges,
  nodes,
}: {
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
}) {
  const graph = createRankGraph({ edges, nodes });

  applyAcyclicRanks({ ...graph, nodes });

  return graph.ranks;
}

function firstIncomingOrder({
  edges,
  nodeId,
  orderById,
}: {
  edges: VisualizationEdge[];
  nodeId: string;
  orderById: Map<string, number>;
}) {
  return edges
    .filter((edge) => edge.target === nodeId)
    .reduce(
      (minOrder, edge) =>
        Math.min(minOrder, orderById.get(edge.source) ?? minOrder),
      Number.POSITIVE_INFINITY
    );
}

function incomingSortOrder({
  edges,
  node,
  orderById,
}: {
  edges: VisualizationEdge[];
  node: VisualizationNode;
  orderById: Map<string, number>;
}) {
  const parentOrder = firstIncomingOrder({ edges, nodeId: node.id, orderById });

  return Number.isFinite(parentOrder)
    ? parentOrder
    : (orderById.get(node.id) ?? 0);
}

function positionRankNodes({
  density,
  direction,
  nodes,
  rankOffset,
}: {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  nodes: VisualizationNode[];
  rankOffset: number;
}) {
  const dimensions = flowDimensions(density);

  const crossAxisSpan =
    nodes.reduce(
      (span, node) =>
        span +
        (direction === "LR" ? nodeHeight(node, density) : dimensions.nodeWidth),
      0
    ) +
    Math.max(0, nodes.length - 1) * dimensions.nodesep;

  let crossAxisCursor = -crossAxisSpan / 2;

  return nodes.map((node) => {
    const height = nodeHeight(node, density);
    const crossAxisSize = direction === "LR" ? height : dimensions.nodeWidth;

    const position =
      direction === "LR"
        ? { x: rankOffset, y: crossAxisCursor }
        : { x: crossAxisCursor, y: rankOffset };

    crossAxisCursor += crossAxisSize + dimensions.nodesep;

    return { node, position };
  });
}

function rankAxisSize({
  density,
  direction,
  nodes,
}: {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  nodes: VisualizationNode[];
}) {
  const dimensions = flowDimensions(density);

  if (direction === "LR") {
    return dimensions.nodeWidth;
  }

  return nodes.reduce(
    (maxHeight, node) => Math.max(maxHeight, nodeHeight(node, density)),
    0
  );
}

function positionNodes({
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
  const dimensions = flowDimensions(density);
  const ranks = computeNodeRanks({ edges, nodes });
  const orderById = new Map(nodes.map((node, index) => [node.id, index]));
  const nodesByRank = new Map<number, VisualizationNode[]>();

  for (const node of nodes) {
    const rank = ranks.get(node.id) ?? FIRST_RANK;

    nodesByRank.set(rank, [...(nodesByRank.get(rank) ?? []), node]);
  }

  const positionedNodes: PositionedVisualizationNode[] = [];
  let rankOffset = 0;

  const orderedRanks = [...nodesByRank.keys()].toSorted(
    (left, right) => left - right
  );

  for (const rank of orderedRanks) {
    const rankNodes = nodesByRank.get(rank) ?? [];

    rankNodes.sort((left, right) => {
      const leftParentOrder = incomingSortOrder({
        edges,
        node: left,
        orderById,
      });

      const rightParentOrder = incomingSortOrder({
        edges,
        node: right,
        orderById,
      });

      return (
        leftParentOrder - rightParentOrder ||
        NODE_KIND_LAYOUT_ORDER[left.kind] -
          NODE_KIND_LAYOUT_ORDER[right.kind] ||
        (orderById.get(left.id) ?? 0) - (orderById.get(right.id) ?? 0)
      );
    });

    positionedNodes.push(
      ...positionRankNodes({ density, direction, nodes: rankNodes, rankOffset })
    );

    rankOffset +=
      rankAxisSize({ density, direction, nodes: rankNodes }) +
      dimensions.ranksep;
  }

  return positionedNodes;
}

export { positionNodes };
