import type { VisualizationDirection } from "../database-visualization-store";
import type { VisualizationEdge, VisualizationNode } from "../graph-model";
import type { FlowCanvasDensity } from "./geometry";
import { flowDimensions, nodeHeight } from "./geometry";

interface PositionedVisualizationNode {
  node: VisualizationNode;
  position: { x: number; y: number };
}

interface RankGraph {
  firstParent: Map<string, number>;
  incomingCounts: Map<string, number>;
  order: Map<string, number>;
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

const childRank = (
  ranks: Map<string, number>,
  source: string,
  target: string
) => Math.max(ranks.get(target) ?? FIRST_RANK, (ranks.get(source) ?? 0) + 1);

const createRankGraph = ({
  edges,
  nodes,
}: {
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
}) => {
  const order = new Map<string, number>();
  const firstParent = new Map<string, number>();
  const incomingCounts = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  const ranks = new Map<string, number>();

  for (const [index, node] of nodes.entries()) {
    order.set(node.id, index);

    incomingCounts.set(node.id, 0);

    outgoing.set(node.id, []);

    ranks.set(node.id, FIRST_RANK);
  }

  for (const edge of edges) {
    const sourceOrder = order.get(edge.source);

    if (sourceOrder === undefined || !order.has(edge.target)) {
      continue;
    }

    firstParent.set(
      edge.target,
      Math.min(sourceOrder, firstParent.get(edge.target) ?? sourceOrder)
    );

    outgoing.get(edge.source)?.push(edge.target);

    incomingCounts.set(edge.target, (incomingCounts.get(edge.target) ?? 0) + 1);
  }

  return {
    firstParent,
    order,
    incomingCounts,
    outgoing,
    ranks,
  } satisfies RankGraph;
};

const rootNodes = (incomingCounts: ReadonlyMap<string, number>) => {
  const queue: string[] = [];

  for (const [id, count] of incomingCounts) {
    if (count === 0) {
      queue.push(id);
    }
  }

  return queue;
};

const applyAcyclicRanks = ({ incomingCounts, outgoing, ranks }: RankGraph) => {
  const queue = rootNodes(incomingCounts);

  for (const source of queue) {
    const targets = outgoing.get(source) ?? [];

    for (const target of targets) {
      ranks.set(target, childRank(ranks, source, target));

      const remaining = (incomingCounts.get(target) ?? 1) - 1;

      incomingCounts.set(target, remaining);

      if (remaining === 0) {
        queue.push(target);
      }
    }
  }
};

const rankOrder =
  ({ firstParent, order }: RankGraph) =>
  (left: VisualizationNode, right: VisualizationNode) => {
    const leftIndex = order.get(left.id) ?? 0;
    const rightIndex = order.get(right.id) ?? 0;

    return (
      (firstParent.get(left.id) ?? leftIndex) -
        (firstParent.get(right.id) ?? rightIndex) ||
      NODE_KIND_LAYOUT_ORDER[left.kind] - NODE_KIND_LAYOUT_ORDER[right.kind] ||
      leftIndex - rightIndex
    );
  };

const positionRankNodes = ({
  density,
  direction,
  nodes,
  rankOffset,
}: {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  nodes: VisualizationNode[];
  rankOffset: number;
}) => {
  const dimensions = flowDimensions(density);

  let crossAxisSpan = Math.max(0, nodes.length - 1) * dimensions.nodesep;

  for (const node of nodes) {
    crossAxisSpan +=
      direction === "LR" ? nodeHeight(node, density) : dimensions.nodeWidth;
  }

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
};

const rankAxisSize = ({
  density,
  direction,
  nodes,
}: {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  nodes: VisualizationNode[];
}) => {
  const dimensions = flowDimensions(density);

  if (direction === "LR") {
    return dimensions.nodeWidth;
  }

  let height = 0;

  for (const node of nodes) {
    height = Math.max(height, nodeHeight(node, density));
  }

  return height;
};

const positionNodes = ({
  density,
  direction,
  edges,
  nodes,
}: {
  density: FlowCanvasDensity;
  direction: VisualizationDirection;
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
}) => {
  const dimensions = flowDimensions(density);
  const graph = createRankGraph({ edges, nodes });

  applyAcyclicRanks(graph);

  const compare = rankOrder(graph);

  const nodesByRank = Map.groupBy(
    nodes,
    (node) => graph.ranks.get(node.id) ?? FIRST_RANK
  );

  const positionedNodes: PositionedVisualizationNode[] = [];
  let rankOffset = 0;

  const orderedRanks = [...nodesByRank].toSorted(
    ([left], [right]) => left - right
  );

  for (const [, rankNodes] of orderedRanks) {
    rankNodes.sort(compare);

    const row = positionRankNodes({
      density,
      direction,
      nodes: rankNodes,
      rankOffset,
    });

    for (const entry of row) {
      positionedNodes.push(entry);
    }

    rankOffset +=
      rankAxisSize({ density, direction, nodes: rankNodes }) +
      dimensions.ranksep;
  }

  return positionedNodes;
};

export { positionNodes };
