import type { VisualizationNode } from "../graph-model";

type FlowCanvasDensity = "compact" | "default";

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
} satisfies Record<
  FlowCanvasDensity,
  {
    baseNodeHeight: number;
    lineHeight: number;
    maxVisibleLines: number;
    nodeWidth: number;
    nodesep: number;
    ranksep: number;
  }
>;

function flowDimensions(density: FlowCanvasDensity) {
  return FLOW_DIMENSIONS[density];
}

function nodeHeight(node: VisualizationNode, density: FlowCanvasDensity) {
  const dimensions = flowDimensions(density);

  return (
    dimensions.baseNodeHeight +
    Math.min(node.data.lines.length, dimensions.maxVisibleLines) *
      dimensions.lineHeight
  );
}

export type { FlowCanvasDensity };

export { flowDimensions, nodeHeight };
