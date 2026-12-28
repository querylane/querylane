import { expect, test } from "@rstest/core";
import type { VisualizationNode } from "../graph-model";
import { createFlowGraph } from "./react-flow-graph";

test("layout follows the earliest visible parent when relationships change", () => {
  const nodes: VisualizationNode[] = [
    "sales",
    "billing",
    "items",
    "orders",
  ].map((id) => ({
    id,
    kind: "table",
    data: { title: id, badges: [], lines: [] },
  }));

  const initial = {
    nodes,
    edges: [
      { id: "hidden", source: "filtered", target: "items" },
      { id: "b", source: "billing", target: "items" },
      { id: "a", source: "billing", target: "orders" },
      { id: "s", source: "sales", target: "orders" },
    ],
    density: "compact" as const,
    direction: "LR" as const,
    selectedNodeId: "orders",
  };

  const { flowNodes } = createFlowGraph(initial);

  expect(flowNodes.map((node) => node.id)).toEqual([
    "sales",
    "billing",
    "orders",
    "items",
  ]);

  const filtered = createFlowGraph({
    ...initial,
    edges: initial.edges.filter((edge) => edge.id !== "s"),
    selectedNodeId: "items",
  });

  expect(filtered.flowNodes.map((node) => node.id)).toEqual([
    "sales",
    "billing",
    "items",
    "orders",
  ]);

  expect(filtered.flowNodes.find((node) => node.data.selected)?.id).toBe(
    "items"
  );
});
