import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import { assertNever } from "@/lib/assert-never";
import { parseResourceLeafId } from "@/lib/resources/parse";
import type { Table } from "@/protogen/querylane/console/v1alpha1/table_pb";
import {
  ConstraintType,
  PolicyCommand,
  TableService,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import { tableSchemaName } from "./catalog-rows";
import type { QueryDataResult } from "./query-cache";
import {
  objectIdentityKey,
  queryDataIdentityKey,
  rememberDerived,
} from "./query-cache";
import type { StructureMapTable } from "./resources";

const MAX_DETAIL_TABLES = 60;

interface TableMetadataResponse {
  columns: Awaited<
    ReturnType<ReturnType<typeof createTableClient>["listTableColumns"]>
  >["columns"];
  constraints: Awaited<
    ReturnType<ReturnType<typeof createTableClient>["listTableConstraints"]>
  >["constraints"];
  indexes: Awaited<
    ReturnType<ReturnType<typeof createTableClient>["listTableIndexes"]>
  >["indexes"];
  policies: Awaited<
    ReturnType<ReturnType<typeof createTableClient>["listTablePolicies"]>
  >["policies"];
  triggers: Awaited<
    ReturnType<ReturnType<typeof createTableClient>["listTableTriggers"]>
  >["triggers"];
}

const EMPTY_STRUCTURE_TABLES: StructureMapTable[] = [];

const inspectableTablesCache = new WeakMap<Table[], Table[]>();

const structureTableRowsCache = new Map<string, StructureMapTable[]>();

const createTableClient = (transport: Transport) =>
  createClient(TableService, transport);

const fetchTableMetadata = async (transport: Transport, parent: string) => {
  const client = createTableClient(transport);

  const [columns, constraints, indexes, policies, triggers] = await Promise.all(
    [
      client.listTableColumns({ parent }),
      client.listTableConstraints({ parent }),
      client.listTableIndexes({ parent }),
      client.listTablePolicies({ parent }),
      client.listTableTriggers({ parent }),
    ]
  );

  return {
    columns: columns.columns,
    constraints: constraints.constraints,
    indexes: indexes.indexes,
    policies: policies.policies,
    triggers: triggers.triggers,
  } satisfies TableMetadataResponse;
};

const constraintKind = (type: ConstraintType) => {
  switch (type) {
    case ConstraintType.PRIMARY_KEY: {
      return "primary_key";
    }
    case ConstraintType.UNIQUE: {
      return "unique";
    }
    case ConstraintType.FOREIGN_KEY: {
      return "foreign_key";
    }
    case ConstraintType.CHECK: {
      return "check";
    }
    case ConstraintType.EXCLUSION: {
      return "exclusion";
    }
    case ConstraintType.UNSPECIFIED: {
      return null;
    }
    default: {
      return assertNever(type);
    }
  }
};

const policyCommandLabel = (command: PolicyCommand) => {
  switch (command) {
    case PolicyCommand.ALL: {
      return "ALL";
    }
    case PolicyCommand.SELECT: {
      return "SELECT";
    }
    case PolicyCommand.INSERT: {
      return "INSERT";
    }
    case PolicyCommand.UPDATE: {
      return "UPDATE";
    }
    case PolicyCommand.DELETE: {
      return "DELETE";
    }
    case PolicyCommand.UNSPECIFIED: {
      return "POLICY";
    }
    default: {
      return assertNever(command);
    }
  }
};

const mergeTableMetadata = (
  table: Table,
  metadata: TableMetadataResponse | undefined
) => {
  const schemaName = tableSchemaName(table);

  return {
    columns:
      metadata?.columns.map((column) => ({
        columnName: column.columnName,
        isNullable: column.isNullable,
        isPrimaryKey: column.isPrimaryKey,
        isUnique: column.isUnique,
        rawType: column.rawType,
      })) ?? [],
    constraints:
      metadata?.constraints.flatMap((constraint) => {
        const kind = constraintKind(constraint.type);

        if (kind === null) {
          return [];
        }

        return [
          {
            columnNames: constraint.columnNames,
            constraintName: constraint.constraintName,
            referencedColumnNames: constraint.referencedColumnNames,
            referencedTable: constraint.referencedTable,
            type: kind,
          },
        ];
      }) ?? [],
    indexes:
      metadata?.indexes.map((index) => ({
        indexName: index.indexName,
        isUnique: index.isUnique,
        keyColumns: index.keyColumns,
        method: index.method,
      })) ?? [],
    policies:
      metadata?.policies.map((policy) => ({
        command: policyCommandLabel(policy.command),
        policyName: policy.policyName,
        roles: policy.roles,
      })) ?? [],
    schemaName,
    tableName: table.displayName || parseResourceLeafId(table.name),
    triggers:
      metadata?.triggers.map((trigger) => ({
        enabled: trigger.enabled,
        events: trigger.events,
        functionName: trigger.functionName,
        timing: trigger.timing,
        triggerName: trigger.triggerName,
      })) ?? [],
  } satisfies StructureMapTable;
};

const inspectableTables = (tables: Table[]) => {
  if (tables.length <= MAX_DETAIL_TABLES) {
    return tables;
  }

  const cached = inspectableTablesCache.get(tables);

  if (cached) {
    return cached;
  }

  const rows = tables.slice(0, MAX_DETAIL_TABLES);

  inspectableTablesCache.set(tables, rows);

  return rows;
};

const structureTableRows = ({
  detailQueries,
  detailTables,
  rawTables,
}: {
  detailQueries: QueryDataResult<TableMetadataResponse>[];
  detailTables: Table[];
  rawTables: Table[];
}) => {
  if (rawTables.length === 0) {
    return EMPTY_STRUCTURE_TABLES;
  }

  const key = [
    objectIdentityKey(rawTables),
    objectIdentityKey(detailTables),
    queryDataIdentityKey(detailQueries),
  ].join("|");

  const cached = structureTableRowsCache.get(key);

  if (cached) {
    return cached;
  }

  const metadataByTable = new Map<string, TableMetadataResponse>();

  for (const [index, query] of detailQueries.entries()) {
    const table = detailTables[index];

    if (table && query.data) {
      metadataByTable.set(table.name, query.data);
    }
  }

  const inspectedNames = new Set(detailTables.map((table) => table.name));

  const rows = rawTables.map((table) =>
    inspectedNames.has(table.name)
      ? mergeTableMetadata(table, metadataByTable.get(table.name))
      : mergeTableMetadata(table, undefined)
  );

  return rememberDerived(structureTableRowsCache, key, rows);
};

export { fetchTableMetadata, inspectableTables, structureTableRows };
