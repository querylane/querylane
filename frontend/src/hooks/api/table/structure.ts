import type { MessageInitShape } from "@bufbuild/protobuf";
import {
  type UseQueryOptions as ConnectUseQueryOptions,
  useQuery as useConnectQuery,
} from "@connectrpc/connect-query";
import type { SkipToken } from "@connectrpc/connect-query-core";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  getTablePartitionMetadata,
  listTableColumns,
  listTableConstraints,
  listTableIndexes,
} from "@/protogen/querylane/console/v1alpha1/table-TableService_connectquery";

export function useListTableColumnsQuery(
  input?: MessageInitShape<(typeof listTableColumns)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof listTableColumns)["output"]>
) {
  return useConnectQuery(listTableColumns, input, {
    ...RESOURCE_QUERY_OPTIONS.tableMetadata,
    ...options,
  });
}

export function useGetTablePartitionMetadataQuery(
  name: string | undefined,
  options?: ConnectUseQueryOptions<(typeof getTablePartitionMetadata)["output"]>
) {
  return useConnectQuery(
    getTablePartitionMetadata,
    isNonEmptyString(name) ? { name } : undefined,
    {
      ...RESOURCE_QUERY_OPTIONS.tableMetadata,
      ...options,
      enabled: Boolean(options?.enabled ?? true) && Boolean(name),
    }
  );
}

export function useListTableConstraintsQuery(
  input?: MessageInitShape<(typeof listTableConstraints)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof listTableConstraints)["output"]>
) {
  return useConnectQuery(listTableConstraints, input, {
    ...RESOURCE_QUERY_OPTIONS.tableMetadata,
    ...options,
  });
}

export function useListTableIndexesQuery(
  input?: MessageInitShape<(typeof listTableIndexes)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof listTableIndexes)["output"]>
) {
  return useConnectQuery(listTableIndexes, input, {
    ...RESOURCE_QUERY_OPTIONS.tableMetadata,
    ...options,
  });
}
