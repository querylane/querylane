import { describe, expect, test } from "@rstest/core";
import {
  FLOW_DIMENSIONS,
  type FlowCanvasDensity,
  positionVisualizationNodes,
} from "@/features/database-visualization/flow-layout";
import type {
  VisualizationEdge,
  VisualizationNode,
} from "@/features/database-visualization/graph-model";

function makeNode(
  id: string,
  kind: VisualizationNode["kind"] = "table",
  lines: string[] = []
): VisualizationNode {
  return {
    data: { badges: [], lines, title: id },
    id,
    kind,
  };
}

function makeEdges(pairs: readonly [string, string][]): VisualizationEdge[] {
  return pairs.map(([source, target], index) => ({
    id: `edge:${index}:${source}->${target}`,
    source,
    target,
  }));
}

describe("positionVisualizationNodes", () => {
  test.each([
    { density: "default", direction: "LR" },
    { density: "compact", direction: "LR" },
    { density: "default", direction: "TB" },
    { density: "compact", direction: "TB" },
  ] as const)(
    "returns empty array for empty graph ($direction/$density)",
    ({ density, direction }) => {
      expect(
        positionVisualizationNodes({
          density,
          direction,
          edges: [],
          nodes: [],
        })
      ).toStrictEqual([]);
    }
  );

  test("assigns longest-path ranks and exact coordinates for chains and diamonds", () => {
    const nodes = [
      makeNode("root", "database"),
      makeNode("branch-view", "view"),
      makeNode("branch-table", "table", ["id uuid"]),
      makeNode("join", "column"),
      makeNode("tail", "index"),
    ];
    const edges = makeEdges([
      ["root", "branch-view"],
      ["root", "branch-table"],
      ["root", "join"],
      ["branch-view", "join"],
      ["branch-table", "join"],
      ["join", "tail"],
    ]);

    const positioned = positionVisualizationNodes({
      density: "default",
      direction: "LR",
      edges,
      nodes,
    });

    const step =
      FLOW_DIMENSIONS.default.nodeWidth + FLOW_DIMENSIONS.default.ranksep;
    expect(
      positioned.map(({ node, position }) => [node.id, position.x])
    ).toStrictEqual([
      ["root", 0],
      ["branch-table", step],
      ["branch-view", step],
      ["join", step * 2],
      ["tail", step * 3],
    ]);
  });

  test("preserves deterministic ordering across cycles, self-loops, disconnected islands, and unknown endpoints", () => {
    const nodes = [
      makeNode("root", "database"),
      makeNode("self-loop", "table"),
      makeNode("cycle-a", "view"),
      makeNode("cycle-b", "schema"),
      makeNode("island-start", "table"),
      makeNode("island-end", "column"),
      makeNode("orphan", "role"),
    ];
    const edges = makeEdges([
      ["root", "self-loop"],
      ["self-loop", "self-loop"],
      ["root", "cycle-a"],
      ["cycle-a", "cycle-b"],
      ["cycle-b", "cycle-a"],
      ["island-start", "island-end"],
      ["missing-source", "orphan"],
      ["root", "missing-target"],
    ]);

    const positioned = positionVisualizationNodes({
      density: "compact",
      direction: "TB",
      edges,
      nodes,
    });

    const rankZeroIds = positioned
      .filter(({ position }) => position.y === 0)
      .map(({ node }) => node.id);
    const rankOneIds = positioned
      .filter(({ position }) => position.y > 0)
      .map(({ node }) => node.id);

    // root, cycle-b (in cycle), island-start, orphan stay on rank 0.
    // self-loop and cycle-a receive rank 1 from root before cycle blocking; island-end gets rank 1 from island-start.
    expect(rankZeroIds).toStrictEqual([
      "root",
      "cycle-b",
      "island-start",
      "orphan",
    ]);
    expect(rankOneIds).toStrictEqual(["self-loop", "cycle-a", "island-end"]);
  });

  test("treats multi-edges identically to single edges", () => {
    const nodes = [
      makeNode("db", "database"),
      makeNode("schema", "schema"),
      makeNode("users", "table"),
      makeNode("orders", "table"),
    ];
    const singleEdges = makeEdges([
      ["db", "schema"],
      ["schema", "users"],
      ["schema", "orders"],
      ["users", "orders"],
    ]);
    const multiEdges = makeEdges([
      ["db", "schema"],
      ["db", "schema"],
      ["schema", "users"],
      ["schema", "orders"],
      ["schema", "orders"],
      ["users", "orders"],
      ["users", "orders"],
    ]);

    for (const density of [
      "default",
      "compact",
    ] satisfies FlowCanvasDensity[]) {
      for (const direction of ["LR", "TB"] as const) {
        const fromSingle = positionVisualizationNodes({
          density,
          direction,
          edges: singleEdges,
          nodes,
        });
        const fromMulti = positionVisualizationNodes({
          density,
          direction,
          edges: multiEdges,
          nodes,
        });
        expect(fromMulti).toStrictEqual(fromSingle);
      }
    }
  });

  test("handles duplicate node IDs and frozen inputs without mutating inputs", () => {
    const first = Object.freeze(makeNode("dup", "table"));
    const second = Object.freeze(makeNode("dup", "schema"));
    const child = Object.freeze(makeNode("child", "column"));
    const nodes = Object.freeze([first, second, child]);
    const edges = Object.freeze([
      Object.freeze({ id: "e1", source: "dup", target: "child" }),
    ]);

    const positioned = positionVisualizationNodes({
      density: "default",
      direction: "LR",
      edges,
      nodes,
    });

    // Both duplicate-id nodes appear in rank 0 sorted by kind (schema before table); child is in rank 1.
    expect(
      positioned.map(({ node, position }) => [node.id, node.kind, position.x])
    ).toStrictEqual([
      ["dup", "schema", 0],
      ["dup", "table", 0],
      ["child", "column", 388],
    ]);
  });

  function appendSchemaTableFixture({
    connections,
    nodes,
    schemaId,
    schemaIndex,
    tableIndex,
  }: {
    connections: [string, string][];
    nodes: VisualizationNode[];
    schemaId: string;
    schemaIndex: number;
    tableIndex: number;
  }) {
    const tableId = `table:${schemaIndex}.${tableIndex}`;
    nodes.push(makeNode(tableId, "table", ["id bigint", "name text"]));
    connections.push([schemaId, tableId]);
    for (let colIndex = 0; colIndex < 4; colIndex += 1) {
      const colId = `col:${schemaIndex}.${tableIndex}.${colIndex}`;
      nodes.push(makeNode(colId, "column"));
      connections.push([tableId, colId]);
    }
    if (tableIndex > 0) {
      connections.push([tableId, `table:${schemaIndex}.${tableIndex - 1}`]);
    }
  }

  function buildSchemaHubFixture() {
    const nodes: VisualizationNode[] = [makeNode("db", "database")];
    const connections: [string, string][] = [];
    for (let schemaIndex = 0; schemaIndex < 4; schemaIndex += 1) {
      const schemaId = `schema:${schemaIndex}`;
      nodes.push(makeNode(schemaId, "schema"));
      connections.push(["db", schemaId]);
      for (let tableIndex = 0; tableIndex < 15; tableIndex += 1) {
        appendSchemaTableFixture({
          connections,
          nodes,
          schemaId,
          schemaIndex,
          tableIndex,
        });
      }
    }
    return { connections, nodes };
  }

  test("reads each edge target at most once in a dense star/hub schema graph", () => {
    const { connections, nodes } = buildSchemaHubFixture();

    let targetReads = 0;
    const edges: VisualizationEdge[] = connections.map(
      ([source, target], index) => ({
        id: `hub:${index}`,
        source,
        get target() {
          targetReads += 1;
          return target;
        },
      })
    );

    const positioned = positionVisualizationNodes({
      density: "compact",
      direction: "LR",
      edges,
      nodes,
    });

    expect(positioned).toHaveLength(nodes.length);
    expect(targetReads).toBe(edges.length);
  });

  test("preserves self-loop rank propagation order when duplicate roots unlock a self-looping node", () => {
    const nodes: VisualizationNode[] = [
      makeNode("root", "table"),
      makeNode("root", "schema"),
      makeNode("loop", "table"),
      makeNode("tail", "table"),
    ];
    const edges: VisualizationEdge[] = [
      { id: "e1", source: "root", target: "loop" },
      { id: "e2", source: "loop", target: "loop" },
      { id: "e3", source: "loop", target: "tail" },
    ];

    const positioned = positionVisualizationNodes({
      density: "default",
      direction: "LR",
      edges,
      nodes,
    });
    const tail = positioned.find((entry) => entry.node.id === "tail");
    // root -> loop puts loop at rank 1; loop -> loop bumps loop to rank 2
    // before loop -> tail runs, placing tail at rank 3 (x = 776, not 388).
    expect(tail?.position.x).toBe(776);
  });
});
