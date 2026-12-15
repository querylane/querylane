import type { MessageInitShape } from "@bufbuild/protobuf";
import { create } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import { useTransport } from "@connectrpc/connect-query";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { paginateAll } from "@/lib/paginate-all";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildDatabaseName } from "@/lib/resources/names";
import { createConnectListAllQueryKey } from "@/lib/rpc/query-key";
import {
  ExtensionService,
  ListExtensionsResponseSchema,
} from "@/protogen/querylane/console/v1alpha1/extension_pb";
import { listExtensions } from "@/protogen/querylane/console/v1alpha1/extension-ExtensionService_connectquery";

interface ListAllQueryOptions {
  enabled?: boolean;
  refetchOnWindowFocus?: boolean;
}

type ListExtensionsInput = MessageInitShape<(typeof listExtensions)["input"]>;

const EXTENSION_LIST_PAGE_SIZE = 50;

const fetchAllExtensions = async (
  transport: Transport,
  input: ListExtensionsInput
) => {
  const client = createClient(ExtensionService, transport);

  const extensions = await paginateAll(
    async (pageToken) =>
      await client.listExtensions({ ...input, pageToken: pageToken ?? "" }),
    (response) => response.extensions
  );

  return create(ListExtensionsResponseSchema, {
    extensions,
    nextPageToken: "",
  });
};

const listAllExtensionsQueryOptions = ({
  input,
  transport,
}: {
  input: ListExtensionsInput;
  transport: Transport;
}) =>
  queryOptions({
    queryFn: async () => await fetchAllExtensions(transport, input),
    queryKey: createConnectListAllQueryKey({
      input,
      method: listExtensions,
      transport,
    }),
    ...RESOURCE_QUERY_OPTIONS.extensionList,
  });

const extensionsForDatabaseQueryInput = ({
  databaseId,
  instanceId,
}: {
  databaseId: string;
  instanceId: string;
}) =>
  ({
    orderBy: "installed desc",
    pageSize: EXTENSION_LIST_PAGE_SIZE,
    parent: buildDatabaseName(instanceId, databaseId),
  }) as const satisfies ListExtensionsInput;

const useListAllExtensionsQuery = (
  input: ListExtensionsInput,
  options?: ListAllQueryOptions
) => {
  const transport = useTransport();

  return useQuery({
    enabled: options?.enabled ?? true,
    ...listAllExtensionsQueryOptions({ input, transport }),
    ...(options?.refetchOnWindowFocus === undefined
      ? {}
      : { refetchOnWindowFocus: options.refetchOnWindowFocus }),
  });
};

export {
  extensionsForDatabaseQueryInput,
  listAllExtensionsQueryOptions,
  useListAllExtensionsQuery,
};
