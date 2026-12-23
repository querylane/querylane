import type { TableConstraint } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { ConstraintType } from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { tableInfo } from "./catalog";
import type { SchemaMapNode } from "./geometry";
import { HEADER_HEIGHT, NODE_WIDTH, ROW_HEIGHT } from "./layout";
import type { SchemaMapTone } from "./palette";

const EDGE_MIN_CONTROL_OFFSET = 72;

interface SchemaMapEdge {
  d: string;
  fromLabel: string;
  id: string;
  source: string;
  target: string;
  toLabel: string;
  tone: SchemaMapTone;
}

const edgesForTable = ({
  constraints,
  nodeById,
  schemaTone,
  table,
}: {
  constraints: TableConstraint[];
  nodeById: Map<string, SchemaMapNode>;
  schemaTone: Map<string, SchemaMapTone>;
  table: ReturnType<typeof tableInfo>;
}) => {
  const source = nodeById.get(table.id);

  if (!source) {
    return [] satisfies SchemaMapEdge[];
  }

  const edges: SchemaMapEdge[] = [];

  for (const constraint of constraints) {
    if (constraint.type !== ConstraintType.FOREIGN_KEY) {
      continue;
    }

    const target = nodeById.get(constraint.referencedTable);

    if (!target) {
      continue;
    }

    edges.push(
      edgeForConstraint({
        constraint,
        source,
        target,
        tone: schemaTone.get(source.schemaName) ?? source.tone,
      })
    );
  }

  return edges;
};

const buildEdges = ({
  constraintsByTable,
  nodeById,
  schemaTone,
  tableInfos,
}: {
  constraintsByTable: Record<string, TableConstraint[]>;
  nodeById: Map<string, SchemaMapNode>;
  schemaTone: Map<string, SchemaMapTone>;
  tableInfos: ReturnType<typeof tableInfo>[];
}) =>
  tableInfos.flatMap((table) =>
    edgesForTable({
      constraints: constraintsByTable[table.id] ?? [],
      nodeById,
      schemaTone,
      table,
    })
  );

const edgeForConstraint = ({
  constraint,
  source,
  target,
  tone,
}: {
  constraint: TableConstraint;
  source: SchemaMapNode;
  target: SchemaMapNode;
  tone: SchemaMapTone;
}) => {
  const sourceColumnName = constraint.columnNames[0] ?? "";
  const targetColumnName = constraint.referencedColumnNames[0] ?? "id";
  const sourceY = edgeAnchorY(source, sourceColumnName);
  const targetY = edgeAnchorY(target, targetColumnName);
  const sourceOnLeft = source.x < target.x;
  const sourceX = sourceOnLeft ? source.x + NODE_WIDTH : source.x;
  const targetX = sourceOnLeft ? target.x : target.x + NODE_WIDTH;

  const control = Math.max(
    EDGE_MIN_CONTROL_OFFSET,
    Math.abs(targetX - sourceX) / 2
  );

  const c1 = sourceOnLeft ? sourceX + control : sourceX - control;
  const c2 = sourceOnLeft ? targetX - control : targetX + control;

  return {
    d: `M ${sourceX} ${sourceY} C ${c1} ${sourceY}, ${c2} ${targetY}, ${targetX} ${targetY}`,
    fromLabel: `${source.name}.${sourceColumnName}`,
    id: `${source.id}:${constraint.constraintName || sourceColumnName}:${target.id}`,
    source: source.id,
    target: target.id,
    toLabel: `${target.name}.${targetColumnName}`,
    tone,
  } satisfies SchemaMapEdge;
};

const edgeAnchorY = (node: SchemaMapNode, columnName: string) => {
  const columnIndex = node.columns.findIndex(
    (column) => column.name === columnName
  );

  if (columnIndex !== -1) {
    return node.y + HEADER_HEIGHT + columnIndex * ROW_HEIGHT + ROW_HEIGHT / 2;
  }

  if (node.truncatedColumnCount > 0) {
    return (
      node.y + HEADER_HEIGHT + node.columns.length * ROW_HEIGHT + ROW_HEIGHT / 2
    );
  }

  return node.y + node.height / 2;
};

export type { SchemaMapEdge };

export { buildEdges };
