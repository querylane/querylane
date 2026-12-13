import type { MessageInitShape } from "@bufbuild/protobuf";
import { createClient, type Transport } from "@connectrpc/connect";
import {
  useQuery as useConnectQuery,
  useTransport,
} from "@connectrpc/connect-query";
import { type InfiniteData, useInfiniteQuery } from "@tanstack/react-query";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildSchemaName } from "@/lib/resources/names";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  type ListViewDependenciesResponse,
  type ListViewsResponse,
  ViewService,
  ViewView,
} from "@/protogen/querylane/console/v1alpha1/view_pb";
import {
  getView,
  type listViews,
} from "@/protogen/querylane/console/v1alpha1/view-ViewService_connectquery";

interface ListAllQueryOptions {
  enabled?: boolean;
  refetchOnWindowFocus?: boolean;
}

const EXPLORER_CATALOG_PAGE_SIZE = 100;

const VIEW_DEPENDENCY_PAGE_SIZE = 100;

function fetchViewsPage(
  transport: Transport,
  input?: MessageInitShape<(typeof listViews)["input"]>,
  pageToken = ""
) {
  const client = createClient(ViewService, transport);

  return client.listViews({
    ...input,
    pageToken,
  });
}

export function useGetViewQuery(
  name: string | undefined,
  view: ViewView = ViewView.BASIC
) {
  return useConnectQuery(
    getView,
    isNonEmptyString(name) ? { name, view } : undefined,
    {
      ...RESOURCE_QUERY_OPTIONS.tableMetadata,
      enabled: Boolean(name),
    }
  );
}

export function useListViewDependenciesQuery(parent: string | undefined) {
  const transport = useTransport();

  return useInfiniteQuery<
    ListViewDependenciesResponse,
    Error,
    InfiniteData<ListViewDependenciesResponse>,
    readonly ["console", "view-dependencies", "list-pages", string | null],
    string
  >({
    ...RESOURCE_QUERY_OPTIONS.tableMetadata,
    enabled: Boolean(parent),
    queryFn: ({ pageParam }) => {
      const client = createClient(ViewService, transport);

      return client.listViewDependencies({
        orderBy: "direction asc, schema_name asc, display_name asc",
        pageSize: VIEW_DEPENDENCY_PAGE_SIZE,
        pageToken: pageParam,
        parent: parent ?? "",
      });
    },
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextPageToken || undefined,
    queryKey: [
      "console",
      "view-dependencies",
      "list-pages",
      parent ?? null,
    ] as const,
  });
}

export function useListViewsInfiniteQuery(
  input?: MessageInitShape<(typeof listViews)["input"]>,
  options?: ListAllQueryOptions
) {
  const transport = useTransport();

  return useInfiniteQuery<
    ListViewsResponse,
    Error,
    InfiniteData<ListViewsResponse>,
    readonly ["console", "views", "list-pages", typeof input | null],
    string
  >({
    enabled: options?.enabled ?? true,
    queryFn: ({ pageParam }) => fetchViewsPage(transport, input, pageParam),
    initialPageParam: "",
    getNextPageParam: (lastPage: ListViewsResponse) =>
      lastPage.nextPageToken || undefined,
    queryKey: ["console", "views", "list-pages", input ?? null] as const,
    ...RESOURCE_QUERY_OPTIONS.tableMetadata,
  });
}

export function viewsForSchemaQueryInput({
  databaseId,
  instanceId,
  schemaId,
  filter,
}: {
  databaseId: string;
  filter?: string | undefined;
  instanceId: string;
  schemaId: string;
}) {
  return {
    view: ViewView.BASIC,
    ...(isNonEmptyString(filter) ? { filter } : {}),
    orderBy: "name asc",
    pageSize: EXPLORER_CATALOG_PAGE_SIZE,
    parent: buildSchemaName(instanceId, databaseId, schemaId),
  } as const satisfies MessageInitShape<(typeof listViews)["input"]>;
}
