import type { MessageInitShape } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import type { UseQueryOptions as ConnectUseQueryOptions } from "@connectrpc/connect-query";
import { useQuery as useConnectQuery } from "@connectrpc/connect-query";
import type { SkipToken } from "@connectrpc/connect-query-core";
import { createQueryOptions } from "@connectrpc/connect-query-core";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildDatabaseName } from "@/lib/resources/names";
import { getDatabase } from "@/protogen/querylane/console/v1alpha1/database-DatabaseService_connectquery";

export const selectedDatabaseQueryOptions = ({
  databaseId,
  instanceId,
  transport,
}: {
  databaseId: string;
  instanceId: string;
  transport: Transport;
}) => ({
  ...createQueryOptions(
    getDatabase,
    { name: buildDatabaseName(instanceId, databaseId) },
    { transport }
  ),
  ...RESOURCE_QUERY_OPTIONS.selectedDatabase,
});

export const useGetDatabaseQuery = (
  input?: MessageInitShape<(typeof getDatabase)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof getDatabase)["output"]>
) =>
  useConnectQuery(getDatabase, input, {
    ...RESOURCE_QUERY_OPTIONS.selectedDatabase,
    ...options,
  });
