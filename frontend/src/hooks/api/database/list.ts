import type { MessageInitShape } from "@bufbuild/protobuf";
import { create } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import { useTransport } from "@connectrpc/connect-query";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { DATABASE_LIST_READ_MASK } from "@/hooks/api/catalog-list-projection";
import { paginateAll } from "@/lib/paginate-all";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildInstanceName } from "@/lib/resources/names";
import { createConnectListAllQueryKey } from "@/lib/rpc/query-key";
import {
  DatabaseService,
  ListDatabasesResponseSchema,
} from "@/protogen/querylane/console/v1alpha1/database_pb";
import { listDatabases } from "@/protogen/querylane/console/v1alpha1/database-DatabaseService_connectquery";

interface ListAllQueryOptions {
  enabled?: boolean;
  refetchOnWindowFocus?: boolean;
}

const fetchAllDatabases = async (
  transport: Transport,
  input?: MessageInitShape<(typeof listDatabases)["input"]>
) => {
  const client = createClient(DatabaseService, transport);

  const databases = await paginateAll(
    async (pageToken) =>
      await client.listDatabases({
        ...input,
        pageToken: pageToken ?? "",
      }),
    (response) => response.databases
  );

  return create(ListDatabasesResponseSchema, {
    databases,
    nextPageToken: "",
  });
};

export const listAllDatabasesQueryOptions = ({
  input,
  transport,
}: {
  input?: MessageInitShape<(typeof listDatabases)["input"]>;
  transport: Transport;
}) =>
  queryOptions({
    queryFn: async () => await fetchAllDatabases(transport, input),
    queryKey: createConnectListAllQueryKey({
      input,
      method: listDatabases,
      transport,
    }),
    ...RESOURCE_QUERY_OPTIONS.databaseList,
  });

export const databasesForInstanceQueryInput = (instanceId: string) =>
  ({
    readMask: DATABASE_LIST_READ_MASK,
    orderBy: "name asc",
    pageSize: 1000,
    parent: buildInstanceName(instanceId),
  }) as const satisfies MessageInitShape<(typeof listDatabases)["input"]>;

export const useListAllDatabasesQuery = (
  input?: MessageInitShape<(typeof listDatabases)["input"]>,
  options?: ListAllQueryOptions
) => {
  const transport = useTransport();

  return useQuery({
    ...listAllDatabasesQueryOptions({
      ...(input === undefined ? {} : { input }),
      transport,
    }),
    enabled: options?.enabled ?? true,
    ...(options?.refetchOnWindowFocus === undefined
      ? {}
      : { refetchOnWindowFocus: options.refetchOnWindowFocus }),
  });
};
