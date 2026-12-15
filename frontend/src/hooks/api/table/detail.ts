import type { Transport } from "@connectrpc/connect";
import { useQuery as useConnectQuery } from "@connectrpc/connect-query";
import { createQueryOptions } from "@connectrpc/connect-query-core";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildTableName } from "@/lib/resources/names";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  getTable,
  listTableColumns,
} from "@/protogen/querylane/console/v1alpha1/table-TableService_connectquery";

export const useGetTableQuery = (name: string | undefined) =>
  useConnectQuery(getTable, isNonEmptyString(name) ? { name } : undefined, {
    ...RESOURCE_QUERY_OPTIONS.tableMetadata,
    enabled: Boolean(name),
  });

export const tableColumnsQueryOptions = ({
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
}) => {
  const parent = buildTableName({ instanceId, databaseId, schemaId, tableId });

  return {
    ...createQueryOptions(listTableColumns, { parent }, { transport }),
    ...RESOURCE_QUERY_OPTIONS.tableMetadata,
  };
};
