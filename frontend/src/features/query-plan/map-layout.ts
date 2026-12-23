import type { PlanNode } from "./explain-plan-model";

const NODE_WIDTH = 176;
const NODE_HEIGHT = 100;
const COLUMN = 232;
const ROW = 142;
const PADDING = 32;

const layoutPlan = (root: PlanNode) => {
  const positions: {
    node: PlanNode;
    depth: number;
    x: number;
    y: number;
  }[] = [];

  let leaves = 0;
  let maxDepth = 0;

  const visit: (node: PlanNode, depth: number) => number = (node, depth) => {
    maxDepth = Math.max(maxDepth, depth);

    const childRows = node.children.map((child) => visit(child, depth + 1));

    const y =
      childRows.length > 0
        ? ((childRows[0] ?? 0) + (childRows.at(-1) ?? 0)) / 2
        : PADDING + leaves * ROW;

    if (childRows.length === 0) {
      leaves += 1;
    }

    positions.push({ node, depth, x: 0, y });

    return y;
  };

  visit(root, 0);

  for (const position of positions) {
    position.x = PADDING + (maxDepth - position.depth) * COLUMN;
  }

  return {
    positions,
    width: PADDING * 2 + maxDepth * COLUMN + NODE_WIDTH,
    height: PADDING * 2 + Math.max(0, leaves - 1) * ROW + NODE_HEIGHT,
  };
};

type MapPosition = ReturnType<typeof layoutPlan>["positions"][number];

export type { MapPosition };

export { layoutPlan, NODE_HEIGHT, NODE_WIDTH };
