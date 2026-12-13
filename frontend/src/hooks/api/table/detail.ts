import type { Transport } from "@connectrpc/connect";
import { useQuery as useConnectQuery } from "@connectrpc/connect-query";
import { createQueryOptions } from "@connectrpc/connect-query-core";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildTableName } from "@/lib/resources/names";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  getTable,
  getTablePartitionMetadata,
  listTableColumns,
  listTableConstraints,
  listTableIndexes,
  listTablePolicies,
  listTableTriggers,
} from "@/protogen/querylane/console/v1alpha1/table-TableService_connectquery";

export function useGetTableQuery(name: string | undefined) {
  return useConnectQuery(
    getTable,
    isNonEmptyString(name) ? { name } : undefined,
    {
      ...RESOURCE_QUERY_OPTIONS.tableMetadata,
      enabled: Boolean(name),
    }
  );
}

export function tableDetailQueryOptions({
  databaseId,
  instanceId,
  schemaId,
  tableId,
  transport,
}: {
  databaseId: string;
  instanceId: string;
  schemaId: string;
  tableId: string;
  transport: Transport;
}) {
  const parent = buildTableName({ instanceId, databaseId, schemaId, tableId });

  const common = {
    ...RESOURCE_QUERY_OPTIONS.tableMetadata,
  } as const;

  return [
    {
      ...createQueryOptions(listTableColumns, { parent }, { transport }),
      ...common,
    },
    {
      ...createQueryOptions(listTableIndexes, { parent }, { transport }),
      ...common,
    },
    {
      ...createQueryOptions(listTableConstraints, { parent }, { transport }),
      ...common,
    },
    {
      ...createQueryOptions(listTablePolicies, { parent }, { transport }),
      ...common,
    },
    {
      ...createQueryOptions(listTableTriggers, { parent }, { transport }),
      ...common,
    },
    {
      ...createQueryOptions(
        getTablePartitionMetadata,
        { name: parent },
        { transport }
      ),
      ...common,
    },
  ] as const;
}

export function assertNoUnhandledTableDetailQueries(queries: readonly []) {
  if (queries.length > 0) {
    throw new Error("Unhandled table detail query options");
  }
}
