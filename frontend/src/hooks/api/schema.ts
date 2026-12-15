import type { MessageInitShape } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import {
  useQuery as useConnectQuery,
  useTransport,
} from "@connectrpc/connect-query";
import type { InfiniteData } from "@tanstack/react-query";
import { useInfiniteQuery } from "@tanstack/react-query";
import { SCHEMA_LIST_READ_MASK } from "@/hooks/api/catalog-list-projection";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildDatabaseName } from "@/lib/resources/names";
import { isNonEmptyString } from "@/lib/value-guards";
import type { ListSchemasResponse } from "@/protogen/querylane/console/v1alpha1/schema_pb";
import { SchemaService } from "@/protogen/querylane/console/v1alpha1/schema_pb";
import type { listSchemas } from "@/protogen/querylane/console/v1alpha1/schema-SchemaService_connectquery";
import { getSchema } from "@/protogen/querylane/console/v1alpha1/schema-SchemaService_connectquery";

interface ListAllQueryOptions {
  enabled?: boolean;
  refetchOnWindowFocus?: boolean;
}

const EXPLORER_CATALOG_PAGE_SIZE = 100;

const fetchSchemasPage = async (
  transport: Transport,
  input?: MessageInitShape<(typeof listSchemas)["input"]>,
  pageToken = ""
) => {
  const client = createClient(SchemaService, transport);

  return await client.listSchemas({
    ...input,
    pageToken,
  });
};

export const useGetSchemaQuery = (name: string | undefined) =>
  useConnectQuery(getSchema, isNonEmptyString(name) ? { name } : undefined, {
    ...RESOURCE_QUERY_OPTIONS.schemaList,
    enabled: Boolean(name),
  });

export const useListSchemasInfiniteQuery = (
  input?: MessageInitShape<(typeof listSchemas)["input"]>,
  options?: ListAllQueryOptions
) => {
  const transport = useTransport();

  return useInfiniteQuery<
    ListSchemasResponse,
    Error,
    InfiniteData<ListSchemasResponse>,
    readonly ["console", "schemas", "list-pages", typeof input | null],
    string
  >({
    enabled: options?.enabled ?? true,
    queryFn: async ({ pageParam }) =>
      await fetchSchemasPage(transport, input, pageParam),
    initialPageParam: "",
    getNextPageParam: (lastPage: ListSchemasResponse) =>
      lastPage.nextPageToken || undefined,
    queryKey: ["console", "schemas", "list-pages", input ?? null] as const,
    ...RESOURCE_QUERY_OPTIONS.schemaList,
  });
};

export const schemasForDatabaseQueryInput = ({
  databaseId,
  instanceId,
  filter,
}: {
  databaseId: string;
  filter?: string | undefined;
  instanceId: string;
}) =>
  ({
    readMask: SCHEMA_LIST_READ_MASK,
    ...(isNonEmptyString(filter) ? { filter } : {}),
    orderBy: "name asc",
    pageSize: EXPLORER_CATALOG_PAGE_SIZE,
    parent: buildDatabaseName(instanceId, databaseId),
  }) as const satisfies MessageInitShape<(typeof listSchemas)["input"]>;
