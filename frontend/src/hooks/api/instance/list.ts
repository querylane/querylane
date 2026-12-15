import type { MessageInitShape } from "@bufbuild/protobuf";
import { create } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import { useTransport } from "@connectrpc/connect-query";
import {
  queryOptions,
  useQuery as useTanStackQuery,
} from "@tanstack/react-query";
import { paginateAll } from "@/lib/paginate-all";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { createConnectListAllQueryKey } from "@/lib/rpc/query-key";
import {
  InstanceService,
  ListInstancesResponseSchema,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { listInstances } from "@/protogen/querylane/console/v1alpha1/instance-InstanceService_connectquery";

interface ListAllQueryOptions {
  enabled?: boolean;
  refetchOnReconnect?: boolean;
  refetchOnWindowFocus?: boolean;
}

const DEFAULT_ALL_INSTANCES_QUERY_INPUT = {
  orderBy: "display_name asc",
  pageSize: 1000,
} as const satisfies MessageInitShape<(typeof listInstances)["input"]>;

const fetchAllInstances = async (
  transport: Transport,
  input?: MessageInitShape<(typeof listInstances)["input"]>
) => {
  const client = createClient(InstanceService, transport);

  const instances = await paginateAll(
    async (pageToken) =>
      await client.listInstances({
        ...input,
        pageToken: pageToken ?? "",
      }),
    (response) => response.instances
  );

  return create(ListInstancesResponseSchema, {
    instances,
    nextPageToken: "",
  });
};

const listAllInstancesQueryOptions = ({
  input = DEFAULT_ALL_INSTANCES_QUERY_INPUT,
  transport,
}: {
  input?: MessageInitShape<(typeof listInstances)["input"]>;
  transport: Transport;
}) =>
  queryOptions({
    queryFn: async () => await fetchAllInstances(transport, input),
    queryKey: createConnectListAllQueryKey({
      input,
      method: listInstances,
      transport,
    }),
    ...RESOURCE_QUERY_OPTIONS.instanceList,
  });

const useListAllInstancesQuery = (
  input?: MessageInitShape<(typeof listInstances)["input"]>,
  options?: ListAllQueryOptions
) => {
  const transport = useTransport();

  return useTanStackQuery({
    ...listAllInstancesQueryOptions({
      input: input ?? DEFAULT_ALL_INSTANCES_QUERY_INPUT,
      transport,
    }),
    enabled: options?.enabled ?? true,
    ...(options?.refetchOnReconnect === undefined
      ? {}
      : { refetchOnReconnect: options.refetchOnReconnect }),
    ...(options?.refetchOnWindowFocus === undefined
      ? {}
      : { refetchOnWindowFocus: options.refetchOnWindowFocus }),
  });
};

export {
  DEFAULT_ALL_INSTANCES_QUERY_INPUT,
  listAllInstancesQueryOptions,
  useListAllInstancesQuery,
};
