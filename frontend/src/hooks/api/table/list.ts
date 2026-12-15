import type { MessageInitShape } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import { useTransport } from "@connectrpc/connect-query";
import type { InfiniteData } from "@tanstack/react-query";
import { useInfiniteQuery } from "@tanstack/react-query";
import { TABLE_LIST_READ_MASK } from "@/hooks/api/catalog-list-projection";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildSchemaName } from "@/lib/resources/names";
import { isNonEmptyString } from "@/lib/value-guards";
import type { ListTablesResponse } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { TableService } from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { listTables } from "@/protogen/querylane/console/v1alpha1/table-TableService_connectquery";

interface ListAllQueryOptions {
  enabled?: boolean;
  refetchOnWindowFocus?: boolean;
}

const EXPLORER_CATALOG_PAGE_SIZE = 100;

const fetchTablesPage = async (
  transport: Transport,
  input?: MessageInitShape<(typeof listTables)["input"]>,
  pageToken = ""
) => {
  const client = createClient(TableService, transport);

  return await client.listTables({
    ...input,
    pageToken,
  });
};

export const useListTablesInfiniteQuery = (
  input?: MessageInitShape<(typeof listTables)["input"]>,
  options?: ListAllQueryOptions
) => {
  const transport = useTransport();

  return useInfiniteQuery<
    ListTablesResponse,
    Error,
    InfiniteData<ListTablesResponse>,
    readonly ["console", "tables", "list-pages", typeof input | null],
    string
  >({
    enabled: options?.enabled ?? true,
    queryFn: async ({ pageParam }) =>
      await fetchTablesPage(transport, input, pageParam),
    initialPageParam: "",
    getNextPageParam: (lastPage: ListTablesResponse) =>
      lastPage.nextPageToken || undefined,
    queryKey: ["console", "tables", "list-pages", input ?? null] as const,
    ...RESOURCE_QUERY_OPTIONS.tableMetadata,
  });
};

export const tablesForSchemaQueryInput = ({
  databaseId,
  instanceId,
  schemaId,
  filter,
  orderBy = "name asc",
}: {
  databaseId: string;
  filter?: string | undefined;
  instanceId: string;
  orderBy?: string | undefined;
  schemaId: string;
}) =>
  ({
    readMask: TABLE_LIST_READ_MASK,
    ...(isNonEmptyString(filter) ? { filter } : {}),
    orderBy,
    pageSize: EXPLORER_CATALOG_PAGE_SIZE,
    parent: buildSchemaName(instanceId, databaseId, schemaId),
  }) as const satisfies MessageInitShape<(typeof listTables)["input"]>;
