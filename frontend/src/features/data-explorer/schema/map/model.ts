import type { SchemaSummary } from "@/features/data-explorer/catalog/items";
import type {
  Column,
  Table,
  TableConstraint,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { View } from "@/protogen/querylane/console/v1alpha1/view_pb";
import {
  buildSchemaOptions,
  buildSchemaOrder,
  tableInfo,
  viewInfo,
} from "./catalog";
import type { SchemaMapEdge } from "./edges";
import { buildEdges } from "./edges";
import type {
  SchemaMapHull,
  SchemaMapNode,
  SchemaMapViewNode,
} from "./geometry";
import { layoutNodes } from "./layout";
import { schemaToneAt } from "./palette";

interface SchemaMapSchemaOption {
  count: number;
  label: string;
  value: string;
}

interface SchemaMapModel {
  edges: SchemaMapEdge[];
  hulls: SchemaMapHull[];
  nodes: SchemaMapNode[];
  schemaOptions: SchemaMapSchemaOption[];
  viewBox: string;
  viewNodes: SchemaMapViewNode[];
  worldHeight: number;
  worldWidth: number;
}

interface SchemaMapFilter {
  query: string;
  schemaName: string;
}

interface BuildSchemaMapModelInput {
  columnsByTable: Record<string, Column[]>;
  constraintsByTable: Record<string, TableConstraint[]>;
  filter: SchemaMapFilter;
  schemas: SchemaSummary[];
  tables: Table[];
  views: View[];
}

const buildSchemaMapModel = ({
  columnsByTable,
  constraintsByTable,
  filter,
  schemas,
  tables,
  views,
}: BuildSchemaMapModelInput) => {
  const schemaOrder = buildSchemaOrder(schemas, tables, views);

  const schemaTone = new Map(
    schemaOrder.map((schemaName, index) => [schemaName, schemaToneAt(index)])
  );

  const tableInfos = tables.map((table) =>
    tableInfo(table, columnsByTable[table.name] ?? [], constraintsByTable)
  );

  const viewInfos = views.map((value) => viewInfo(value));
  const schemaOptions = buildSchemaOptions(schemaOrder, tableInfos);
  const normalizedQuery = filter.query.trim().toLowerCase();

  const activeSchema =
    filter.schemaName && filter.schemaName !== "All" ? filter.schemaName : "";

  const visibleTables = tableInfos.filter(
    (table) =>
      (!activeSchema || table.schemaName === activeSchema) &&
      matchesTableQuery(table, normalizedQuery)
  );

  const visibleViews = viewInfos.filter(
    (view) =>
      (!activeSchema || view.schemaName === activeSchema) &&
      matchesViewQuery(view, normalizedQuery)
  );

  const layout = layoutNodes({
    constraintsByTable,
    schemaOrder,
    schemaTone,
    tableInfos: visibleTables,
    viewInfos: visibleViews,
  });

  const nodeById = new Map(layout.nodes.map((node) => [node.id, node]));

  const edges = buildEdges({
    constraintsByTable,
    nodeById,
    schemaTone,
    tableInfos: visibleTables,
  });

  return {
    edges,
    hulls: layout.hulls,
    nodes: layout.nodes,
    schemaOptions,
    viewBox: `0 0 ${layout.worldWidth} ${layout.worldHeight}`,
    viewNodes: layout.viewNodes,
    worldHeight: layout.worldHeight,
    worldWidth: layout.worldWidth,
  } satisfies SchemaMapModel;
};

const matchesTableQuery = (
  table: ReturnType<typeof tableInfo>,
  normalizedQuery: string
) => {
  if (!normalizedQuery) {
    return true;
  }

  return (
    table.displayName.toLowerCase().includes(normalizedQuery) ||
    table.schemaName.toLowerCase().includes(normalizedQuery) ||
    table.columns.some(
      (column) =>
        column.columnName.toLowerCase().includes(normalizedQuery) ||
        column.rawType.toLowerCase().includes(normalizedQuery)
    )
  );
};

const matchesViewQuery = (
  view: ReturnType<typeof viewInfo>,
  normalizedQuery: string
) => {
  if (!normalizedQuery) {
    return true;
  }

  return (
    view.displayName.toLowerCase().includes(normalizedQuery) ||
    view.schemaName.toLowerCase().includes(normalizedQuery) ||
    view.definitionLabel.toLowerCase().includes(normalizedQuery)
  );
};

export type { BuildSchemaMapModelInput, SchemaMapModel, SchemaMapSchemaOption };

export { buildSchemaMapModel };
