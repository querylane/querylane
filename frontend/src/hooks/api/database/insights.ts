import type { MessageInitShape } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import {
  type UseQueryOptions as ConnectUseQueryOptions,
  useQuery as useConnectQuery,
} from "@connectrpc/connect-query";
import type { SkipToken } from "@connectrpc/connect-query-core";
import { createQueryOptions } from "@connectrpc/connect-query-core";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildDatabaseName } from "@/lib/resources/names";
import { getDatabaseQueryInsights } from "@/protogen/querylane/console/v1alpha1/database-DatabaseService_connectquery";

export function databaseQueryInsightsQueryOptions({
  databaseId,
  instanceId,
  transport,
}: {
  databaseId: string;
  instanceId: string;
  transport: Transport;
}) {
  return {
    ...createQueryOptions(
      getDatabaseQueryInsights,
      { name: buildDatabaseName(instanceId, databaseId) },
      { transport }
    ),
    ...RESOURCE_QUERY_OPTIONS.selectedDatabase,
  };
}

export function useGetDatabaseQueryInsightsQuery(
  input?:
    | MessageInitShape<(typeof getDatabaseQueryInsights)["input"]>
    | SkipToken,
  options?: ConnectUseQueryOptions<(typeof getDatabaseQueryInsights)["output"]>
) {
  return useConnectQuery(getDatabaseQueryInsights, input, {
    ...RESOURCE_QUERY_OPTIONS.selectedDatabase,
    ...options,
  });
}
