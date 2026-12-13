import { isNonEmptyString } from "@/lib/value-guards";
import type { VisualizationEdge, VisualizationNode } from "../graph-model";
import { tableNodeId } from "./node-ids";
import type {
  StructureConstraintKind,
  StructureMapColumn,
  StructureMapConstraint,
  StructureMapTable,
} from "./resources";

const REFERENCED_TABLE_PATTERN =
  /\/schemas\/(?<capture1>[^/]+)\/tables\/(?<capture2>[^/]+)$/u;

function columnNodeId(
  schemaName: string,
  tableName: string,
  columnName: string
) {
  return `column:${schemaName}.${tableName}.${columnName}`;
}

function keyNodeId(
  schemaName: string,
  tableName: string,
  constraintName: string
) {
  return `key:${schemaName}.${tableName}.${constraintName}`;
}

function constraintNodeId(
  schemaName: string,
  tableName: string,
  constraintName: string
) {
  return `constraint:${schemaName}.${tableName}.${constraintName}`;
}

function indexNodeId(schemaName: string, tableName: string, indexName: string) {
  return `index:${schemaName}.${tableName}.${indexName}`;
}

function policyNodeId(
  schemaName: string,
  tableName: string,
  policyName: string
) {
  return `policy:${schemaName}.${tableName}.${policyName}`;
}

function triggerNodeId(
  schemaName: string,
  tableName: string,
  triggerName: string
) {
  return `trigger:${schemaName}.${tableName}.${triggerName}`;
}

function columnBadges(column: StructureMapColumn) {
  const badges = ["COLUMN"];

  if (column.isPrimaryKey) {
    badges.push("PK");
  }

  if (column.isUnique === true) {
    badges.push("UNIQUE");
  }

  if (!(column.isNullable || column.isPrimaryKey)) {
    badges.push("NOT NULL");
  }

  return badges;
}

function constraintTypeLabel(type: StructureConstraintKind) {
  return type.toUpperCase().replaceAll("_", " ");
}

function keyConstraint(type: StructureConstraintKind) {
  return type === "primary_key" || type === "unique" || type === "foreign_key";
}

function referencedTableIdentity(resourceName: string) {
  const match = REFERENCED_TABLE_PATTERN.exec(resourceName);

  if (!match) {
    return null;
  }

  const [, schemaName, tableName] = match;

  if (
    !(
      isNonEmptyString(schemaName) &&
      typeof tableName === "string" &&
      tableName.length > 0
    )
  ) {
    return null;
  }

  return { schemaName, tableName } satisfies {
    schemaName: string;
    tableName: string;
  } | null;
}

function buildForeignKeyRelationshipLabel(constraint: StructureMapConstraint) {
  const source = constraint.columnNames.join(", ");
  const target = constraint.referencedColumnNames.join(", ");

  if (source && target) {
    return `references ${source} → ${target}`;
  }

  return "references";
}

function appendColumnNodes(
  table: StructureMapTable,
  nodes: VisualizationNode[],
  edges: VisualizationEdge[]
) {
  const tableId = tableNodeId(table.schemaName, table.tableName);

  for (const column of table.columns) {
    const id = columnNodeId(
      table.schemaName,
      table.tableName,
      column.columnName
    );

    nodes.push({
      data: {
        badges: columnBadges(column),
        lines: column.rawType ? [column.rawType] : [],
        subtitle: table.tableName,
        title: column.columnName,
      },
      id,
      kind: "column",
    });

    edges.push({
      description: `Column ${column.columnName} on ${table.tableName}`,
      id: `${tableId}->${id}`,
      source: tableId,
      target: id,
    });
  }
}

function appendMissingReferencedTable(
  referenced: { schemaName: string; tableName: string },
  nodes: VisualizationNode[],
  tableIds: Set<string>
) {
  const target = tableNodeId(referenced.schemaName, referenced.tableName);

  if (tableIds.has(target)) {
    return target;
  }

  nodes.push({
    data: {
      badges: ["REFERENCED"],
      lines: ["Referenced table not loaded"],
      navigation: {
        category: "tables",
        name: referenced.tableName,
        schema: referenced.schemaName,
        to: "explorer",
      },
      subtitle: referenced.schemaName,
      title: referenced.tableName,
    },
    id: target,
    kind: "table",
  });

  tableIds.add(target);

  return target;
}

function appendForeignKeyReferenceEdge({
  constraint,
  edges,
  id,
  nodes,
  tableIds,
}: {
  constraint: StructureMapConstraint;
  edges: VisualizationEdge[];
  id: string;
  nodes: VisualizationNode[];
  tableIds: Set<string>;
}) {
  if (constraint.type !== "foreign_key") {
    return;
  }

  const referenced = referencedTableIdentity(constraint.referencedTable);

  if (!referenced) {
    return;
  }

  const target = appendMissingReferencedTable(referenced, nodes, tableIds);

  edges.push({
    description: buildForeignKeyRelationshipLabel(constraint),
    id: `${id}->${target}`,
    label: buildForeignKeyRelationshipLabel(constraint),
    source: id,
    target,
  });
}

function appendKeyOrConstraintNode({
  constraint,
  edges,
  nodes,
  table,
  tableIds,
}: {
  constraint: StructureMapConstraint;
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
  table: StructureMapTable;
  tableIds: Set<string>;
}) {
  const isKey = keyConstraint(constraint.type);

  const id = isKey
    ? keyNodeId(table.schemaName, table.tableName, constraint.constraintName)
    : constraintNodeId(
        table.schemaName,
        table.tableName,
        constraint.constraintName
      );

  const tableId = tableNodeId(table.schemaName, table.tableName);
  const label = constraintTypeLabel(constraint.type);

  nodes.push({
    data: {
      badges: [label],
      lines: constraint.columnNames,
      subtitle: table.tableName,
      title: constraint.constraintName || label,
    },
    id,
    kind: isKey ? "key" : "constraint",
  });

  edges.push({
    description: `${label} ${constraint.constraintName} on ${table.tableName}`,
    id: `${tableId}->${id}`,
    source: tableId,
    target: id,
  });

  appendForeignKeyReferenceEdge({ constraint, edges, id, nodes, tableIds });
}

function appendKeyAndConstraintNodes({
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
    for (const constraint of table.constraints) {
      appendKeyOrConstraintNode({
        constraint,
        edges,
        nodes,
        table,
        tableIds,
      });
    }
  }
}

function appendIndexNodes(
  table: StructureMapTable,
  nodes: VisualizationNode[],
  edges: VisualizationEdge[]
) {
  const tableId = tableNodeId(table.schemaName, table.tableName);

  for (const index of table.indexes) {
    const id = indexNodeId(table.schemaName, table.tableName, index.indexName);

    nodes.push({
      data: {
        badges: [index.isUnique ? "UNIQUE INDEX" : "INDEX"],
        lines: [index.method, ...index.keyColumns].filter(Boolean),
        subtitle: table.tableName,
        title: index.indexName,
      },
      id,
      kind: "index",
    });

    edges.push({
      description: `Index ${index.indexName} on ${table.tableName}`,
      id: `${tableId}->${id}`,
      source: tableId,
      target: id,
    });
  }
}

function appendPolicyNodes(
  table: StructureMapTable,
  nodes: VisualizationNode[],
  edges: VisualizationEdge[]
) {
  const tableId = tableNodeId(table.schemaName, table.tableName);

  for (const policy of table.policies) {
    const id = policyNodeId(
      table.schemaName,
      table.tableName,
      policy.policyName
    );

    nodes.push({
      data: {
        badges: ["POLICY"],
        lines: [policy.command, ...policy.roles].filter(Boolean),
        subtitle: table.tableName,
        title: policy.policyName,
      },
      id,
      kind: "policy",
    });

    edges.push({
      description: `Policy ${policy.policyName} on ${table.tableName}`,
      id: `${tableId}->${id}`,
      source: tableId,
      target: id,
    });
  }
}

function appendTriggerNodes(
  table: StructureMapTable,
  nodes: VisualizationNode[],
  edges: VisualizationEdge[]
) {
  const tableId = tableNodeId(table.schemaName, table.tableName);

  for (const trigger of table.triggers) {
    const id = triggerNodeId(
      table.schemaName,
      table.tableName,
      trigger.triggerName
    );

    const triggerEvent = [trigger.timing, trigger.events.join(", ")]
      .filter(Boolean)
      .join(" ");

    nodes.push({
      data: {
        badges: [trigger.enabled ? "TRIGGER" : "DISABLED TRIGGER"],
        lines: [triggerEvent, trigger.functionName].filter(Boolean),
        subtitle: table.tableName,
        title: trigger.triggerName,
      },
      id,
      kind: "trigger",
    });

    edges.push({
      description: `Trigger ${trigger.triggerName} on ${table.tableName}`,
      id: `${tableId}->${id}`,
      source: tableId,
      target: id,
    });
  }
}

function appendTableResourceNodes({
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
    appendColumnNodes(table, nodes, edges);

    appendIndexNodes(table, nodes, edges);

    appendPolicyNodes(table, nodes, edges);

    appendTriggerNodes(table, nodes, edges);
  }

  appendKeyAndConstraintNodes({ tables, nodes, edges, tableIds });
}

export { appendTableResourceNodes };
