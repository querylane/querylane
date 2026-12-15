"use client";

import { useTransport } from "@connectrpc/connect-query";
import { createQueryOptions } from "@connectrpc/connect-query-core";
import { useQueries } from "@tanstack/react-query";
import type { SchemaSummary } from "@/features/data-explorer/catalog/items";
import { tablesForSchemaQueryInput } from "@/hooks/api/table/list";
import { viewsForSchemaQueryInput } from "@/hooks/api/view/queries";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import type {
  Column,
  TableConstraint,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import {
  listTableColumns,
  listTableConstraints,
  listTables,
} from "@/protogen/querylane/console/v1alpha1/table-TableService_connectquery";
import { listViews } from "@/protogen/querylane/console/v1alpha1/view-ViewService_connectquery";

const useSchemaMapCatalog = ({
  databaseId,
  enabled,
  instanceId,
  schemas,
}: {
  databaseId: string;
  enabled: boolean;
  instanceId: string;
  schemas: SchemaSummary[];
}) => {
  const transport = useTransport();

  const tableQueries = useQueries({
    queries: schemas.map((schema) => ({
      ...createQueryOptions(
        listTables,
        tablesForSchemaQueryInput({
          databaseId,
          instanceId,
          schemaId: schema.id,
        }),
        { transport }
      ),
      ...RESOURCE_QUERY_OPTIONS.tableMetadata,
      enabled,
    })),
  });

  const viewQueries = useQueries({
    queries: schemas.map((schema) => ({
      ...createQueryOptions(
        listViews,
        viewsForSchemaQueryInput({
          databaseId,
          instanceId,
          schemaId: schema.id,
        }),
        { transport }
      ),
      ...RESOURCE_QUERY_OPTIONS.tableMetadata,
      enabled,
    })),
  });

  const tables = tableQueries.flatMap((query) => query.data?.tables ?? []);
  const views = viewQueries.flatMap((query) => query.data?.views ?? []);
  const tableNames = tables.map((table) => table.name);

  const columnQueries = useQueries({
    queries: tableNames.map((tableName) => ({
      ...createQueryOptions(
        listTableColumns,
        { parent: tableName },
        { transport }
      ),
      ...RESOURCE_QUERY_OPTIONS.tableMetadata,
      enabled,
    })),
  });

  const constraintQueries = useQueries({
    queries: tableNames.map((tableName) => ({
      ...createQueryOptions(
        listTableConstraints,
        { parent: tableName },
        { transport }
      ),
      ...RESOURCE_QUERY_OPTIONS.tableMetadata,
      enabled,
    })),
  });

  const columnsByTable: Record<string, Column[]> = {};
  const constraintsByTable: Record<string, TableConstraint[]> = {};
  const failedTableNames = new Set<string>();

  for (const [index, tableName] of tableNames.entries()) {
    if (columnQueries[index]?.error || constraintQueries[index]?.error) {
      failedTableNames.add(tableName);

      continue;
    }

    columnsByTable[tableName] = columnQueries[index]?.data?.columns ?? [];

    constraintsByTable[tableName] =
      constraintQueries[index]?.data?.constraints ?? [];
  }

  const queryErrors = [
    ...tableQueries,
    ...viewQueries,
    ...columnQueries,
    ...constraintQueries,
  ].filter((query) => query.error);

  return {
    columnsByTable,
    constraintsByTable,
    errorCount: queryErrors.length,
    isLoading:
      tableQueries.some((query) => query.isLoading) ||
      viewQueries.some((query) => query.isLoading) ||
      columnQueries.some((query) => query.isLoading) ||
      constraintQueries.some((query) => query.isLoading),
    isTruncated:
      tableQueries.some((query) => Boolean(query.data?.nextPageToken)) ||
      viewQueries.some((query) => Boolean(query.data?.nextPageToken)),
    tables: tables.filter((table) => !failedTableNames.has(table.name)),
    views,
  };
};

export { useSchemaMapCatalog };
