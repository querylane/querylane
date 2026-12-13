import type { VisualizationEdge, VisualizationNode } from "./graph-model";
import { schemaNodeId, tableNodeId, viewNodeId } from "./structure/node-ids";
import type {
  StructureMapSchema,
  StructureMapTable,
  StructureMapView,
} from "./structure/resources";
import { appendTableResourceNodes } from "./structure/table-nodes";

interface StructureMapModelInput {
  databaseName: string;
  schemas: StructureMapSchema[];
  tables: StructureMapTable[];
  views: StructureMapView[];
}

interface StructureMapSummary {
  foreignKeyCount: number;
  policyCount: number;
  schemaCount: number;
  tableCount: number;
  triggerCount: number;
  viewCount: number;
}

interface StructureMapModel {
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
  summary: StructureMapSummary;
}

function viewBadge(view: StructureMapView) {
  return view.viewType === "materialized" ? "MATERIALIZED VIEW" : "VIEW";
}

function databaseNode(input: StructureMapModelInput) {
  return {
    data: {
      badges: ["DATABASE"],
      lines: [
        `${input.schemas.length} schemas`,
        `${input.tables.length} tables`,
        `${input.views.length} views`,
      ],
      title: input.databaseName,
    },
    id: `database:${input.databaseName}`,
    kind: "database",
  } satisfies VisualizationNode;
}

function appendViewNodes(
  views: StructureMapView[],
  nodes: VisualizationNode[],
  edges: VisualizationEdge[]
) {
  for (const view of views) {
    const id = viewNodeId(view.schemaName, view.viewName);

    nodes.push({
      data: {
        badges: [viewBadge(view)],
        lines: [],
        navigation: {
          category: "views",
          name: view.viewName,
          schema: view.schemaName,
          to: "explorer",
        },
        subtitle: view.schemaName,
        title: view.viewName,
      },
      id,
      kind: "view",
    });

    edges.push({
      description: `View ${view.viewName} in ${view.schemaName}`,
      id: `${schemaNodeId(view.schemaName)}->${id}`,
      source: schemaNodeId(view.schemaName),
      target: id,
    });
  }
}

function appendSchemaNodes(
  input: StructureMapModelInput,
  nodes: VisualizationNode[],
  edges: VisualizationEdge[]
) {
  for (const schema of input.schemas) {
    const schemaId = schemaNodeId(schema.name);

    nodes.push({
      data: {
        badges: ["SCHEMA"],
        lines: [],
        navigation: { schema: schema.name, to: "explorer" },
        title: schema.name,
      },
      id: schemaId,
      kind: "schema",
    });

    edges.push({
      description: `Schema ${schema.name} belongs to ${input.databaseName}`,
      id: `database:${input.databaseName}->${schemaId}`,
      label: "contains",
      source: `database:${input.databaseName}`,
      target: schemaId,
    });
  }
}

function appendTableNodes({
  tables,
  nodes,
  edges,
  tableIds,
}: {
  tables: StructureMapTable[];
  nodes: VisualizationNode[];
  edges: VisualizationEdge[];
  tableIds: Set<string>;
}) {
  for (const table of tables) {
    const id = tableNodeId(table.schemaName, table.tableName);

    tableIds.add(id);

    nodes.push({
      data: {
        badges: ["TABLE"],
        lines: [],
        navigation: {
          category: "tables",
          name: table.tableName,
          schema: table.schemaName,
          to: "explorer",
        },
        subtitle: table.schemaName,
        title: table.tableName,
      },
      id,
      kind: "table",
    });

    edges.push({
      description: `Table ${table.tableName} in ${table.schemaName}`,
      id: `${schemaNodeId(table.schemaName)}->${id}`,
      source: schemaNodeId(table.schemaName),
      target: id,
    });
  }
}

function buildSummary(input: StructureMapModelInput) {
  return {
    foreignKeyCount: input.tables.reduce(
      (count, table) =>
        count +
        table.constraints.filter(
          (constraint) => constraint.type === "foreign_key"
        ).length,
      0
    ),
    policyCount: input.tables.reduce(
      (count, table) => count + table.policies.length,
      0
    ),
    schemaCount: input.schemas.length,
    tableCount: input.tables.length,
    triggerCount: input.tables.reduce(
      (count, table) => count + table.triggers.length,
      0
    ),
    viewCount: input.views.length,
  } satisfies StructureMapSummary;
}

function buildStructureMapModel(input: StructureMapModelInput) {
  const nodes: VisualizationNode[] = [databaseNode(input)];
  const edges: VisualizationEdge[] = [];
  const tableIds = new Set<string>();

  appendSchemaNodes(input, nodes, edges);

  appendTableNodes({ tables: input.tables, nodes, edges, tableIds });

  appendTableResourceNodes({ tables: input.tables, nodes, edges, tableIds });

  appendViewNodes(input.views, nodes, edges);

  return {
    edges,
    nodes,
    summary: buildSummary(input),
  } satisfies StructureMapModel;
}

export type { StructureMapSummary };

export { buildStructureMapModel };
