import type { VisualizationEdge, VisualizationNode } from "../graph-model";

type DatabaseMapVisibleNodeKind = Extract<
  VisualizationNode["kind"],
  | "column"
  | "constraint"
  | "index"
  | "key"
  | "policy"
  | "schema"
  | "table"
  | "trigger"
  | "view"
>;

type DatabaseMapNodeVisibility = Record<DatabaseMapVisibleNodeKind, boolean>;

const DATABASE_MAP_NODE_FILTERS = [
  {
    description: "Database namespaces",
    kind: "schema",
    label: "Schemas",
  },
  {
    description: "Relational tables",
    kind: "table",
    label: "Tables",
  },
  {
    description: "Standard and materialized views",
    kind: "view",
    label: "Views",
  },
  {
    description: "Table columns",
    kind: "column",
    label: "Columns",
  },
  {
    description: "Primary, unique, and foreign keys",
    kind: "key",
    label: "Keys",
  },
  {
    description: "Check and exclusion constraints",
    kind: "constraint",
    label: "Constraints",
  },
  {
    description: "Table indexes",
    kind: "index",
    label: "Indexes",
  },
  {
    description: "Row-level security policies",
    kind: "policy",
    label: "Policies",
  },
  {
    description: "Table triggers",
    kind: "trigger",
    label: "Triggers",
  },
] satisfies {
  description: string;
  kind: DatabaseMapVisibleNodeKind;
  label: string;
}[];

const DEFAULT_DATABASE_MAP_NODE_VISIBILITY = {
  column: false,
  constraint: true,
  index: false,
  key: false,
  policy: true,
  schema: true,
  table: false,
  trigger: true,
  view: false,
} satisfies DatabaseMapNodeVisibility;

const ALL_DATABASE_MAP_NODE_VISIBILITY = {
  column: true,
  constraint: true,
  index: true,
  key: true,
  policy: true,
  schema: true,
  table: true,
  trigger: true,
  view: true,
} satisfies DatabaseMapNodeVisibility;

const isDatabaseMapVisibleNodeKind = (
  kind: VisualizationNode["kind"]
): kind is DatabaseMapVisibleNodeKind =>
  DATABASE_MAP_NODE_FILTERS.some((filter) => filter.kind === kind);

const isDatabaseMapNodeVisible = (
  node: VisualizationNode,
  visibleNodeKinds: DatabaseMapNodeVisibility
) => {
  if (!isDatabaseMapVisibleNodeKind(node.kind)) {
    return true;
  }

  return visibleNodeKinds[node.kind];
};

const filterStructureMapModel = ({
  edges,
  nodes,
  visibleNodeKinds,
}: {
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
  visibleNodeKinds: DatabaseMapNodeVisibility;
}) => {
  const visibleNodes = nodes.filter((node) =>
    isDatabaseMapNodeVisible(node, visibleNodeKinds)
  );

  const visibleNodeIds = new Set(visibleNodes.map((node) => node.id));

  return {
    edges: edges.filter(
      (edge) =>
        visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)
    ),
    nodes: visibleNodes,
  } satisfies { edges: VisualizationEdge[]; nodes: VisualizationNode[] };
};

export type { DatabaseMapNodeVisibility, DatabaseMapVisibleNodeKind };

export {
  ALL_DATABASE_MAP_NODE_VISIBILITY,
  DATABASE_MAP_NODE_FILTERS,
  DEFAULT_DATABASE_MAP_NODE_VISIBILITY,
  filterStructureMapModel,
};
