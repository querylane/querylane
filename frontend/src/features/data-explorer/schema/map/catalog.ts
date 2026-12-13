import type { SchemaSummary } from "@/features/data-explorer/catalog/items";
import {
  parseResourceLeafId,
  parseTableQualifiedName,
} from "@/lib/resources/parse";
import type {
  Column,
  Table,
  TableConstraint,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import { ConstraintType } from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { View } from "@/protogen/querylane/console/v1alpha1/view_pb";
import { MAX_VISIBLE_COLUMNS, rowLabel } from "./geometry";

const TYPE_MODIFIER_PATTERN = /\(.+\)/u;

type TableInfo = ReturnType<typeof tableInfo>;

type ViewInfo = ReturnType<typeof viewInfo>;

function buildSchemaOrder(
  schemas: SchemaSummary[],
  tables: Table[],
  views: View[]
) {
  const ordered = new Set(schemas.map((schema) => schema.name));

  for (const table of tables) {
    ordered.add(schemaNameForTable(table));
  }

  for (const view of views) {
    ordered.add(viewSchemaName(view));
  }

  return [...ordered] satisfies string[];
}

function buildSchemaOptions(
  schemaOrder: string[],
  tableInfos: ReturnType<typeof tableInfo>[]
) {
  const counts = new Map(schemaOrder.map((schema) => [schema, 0]));

  for (const table of tableInfos) {
    counts.set(table.schemaName, (counts.get(table.schemaName) ?? 0) + 1);
  }

  return schemaOrder.map((schema) => ({
    count: counts.get(schema) ?? 0,
    label: schema,
    value: schema,
  }));
}

function tableInfo(
  table: Table,
  columns: Column[],
  constraintsByTable: Record<string, TableConstraint[]>
) {
  const qualified = tableSafeQualifiedName(table.name);
  const foreignKeyColumns = new Set<string>();
  const constraints = constraintsByTable[table.name] ?? [];

  for (const constraint of constraints) {
    if (constraint.type === ConstraintType.FOREIGN_KEY) {
      for (const columnName of constraint.columnNames) {
        foreignKeyColumns.add(columnName);
      }
    }
  }

  const visibleColumns = columns
    .slice(0, MAX_VISIBLE_COLUMNS)
    .map((column) => ({
      isForeignKey: foreignKeyColumns.has(column.columnName),
      isPrimaryKey: column.isPrimaryKey,
      name: column.columnName,
      type: simplifyType(column.rawType),
    }));

  return {
    columns,
    displayName: table.displayName || qualified.table,
    id: table.name,
    rowLabel: rowLabel(table.rowCount),
    schemaName: qualified.schema,
    visibleColumns,
  };
}

function viewInfo(view: View) {
  return {
    definitionLabel: view.definition
      ? view.definition.replaceAll(/\s+/gu, " ").trim()
      : "View definition",
    displayName: view.displayName || parseResourceLeafId(view.name),
    id: view.name,
    schemaName: viewSchemaName(view),
  };
}

function schemaNameForTable(table: Table) {
  return tableSafeQualifiedName(table.name).schema;
}

function viewSchemaName(view: View) {
  const segments = view.name.split("/");
  const schemaIndex = segments.indexOf("schemas");
  const schemaSegment = segments[schemaIndex + 1];

  if (
    schemaIndex !== -1 &&
    typeof schemaSegment === "string" &&
    schemaSegment.length > 0
  ) {
    return decodeResourceSegment(schemaSegment);
  }

  return "public";
}

function tableSafeQualifiedName(name: string) {
  try {
    return parseTableQualifiedName(name);
  } catch {
    return { schema: "public", table: parseResourceLeafId(name) };
  }
}

function decodeResourceSegment(segment: string) {
  return segment.replaceAll("%2F", "/").replaceAll("%25", "%");
}

function simplifyType(rawType: string) {
  return rawType.replace(TYPE_MODIFIER_PATTERN, "");
}

export type { TableInfo, ViewInfo };

export { buildSchemaOptions, buildSchemaOrder, tableInfo, viewInfo };
