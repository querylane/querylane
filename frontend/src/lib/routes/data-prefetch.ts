import { create } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import { createQueryOptions } from "@connectrpc/connect-query-core";
import { selectedDatabaseQueryOptions } from "@/hooks/api/database/detail";
import {
  databasesForInstanceQueryInput,
  listAllDatabasesQueryOptions,
} from "@/hooks/api/database/list";
import {
  extensionsForDatabaseQueryInput,
  listAllExtensionsQueryOptions,
} from "@/hooks/api/extension";
import { selectedInstanceQueryOptions } from "@/hooks/api/instance/detail";
import { listAllInstancesQueryOptions } from "@/hooks/api/instance/list";
import { tableDetailQueryOptions } from "@/hooks/api/table/detail";
import { captureException } from "@/lib/diagnostics";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import {
  prefetchRouteQuery,
  type RoutePrefetchClient,
} from "@/lib/routes/prefetch";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  CellValueMode,
  ReadRowsRequestSchema,
  RowCountMode,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { readRows } from "@/protogen/querylane/console/v1alpha1/table_data-TableDataService_connectquery";

interface RouteDataContext {
  queryClient: RoutePrefetchClient;
  transport: Transport;
}

interface InstanceRouteParams {
  instanceId: string;
}

interface DatabaseRouteParams extends InstanceRouteParams {
  databaseId: string;
}

interface ExplorerRouteSearch {
  category?: string;
  name?: string;
  schema?: string;
}

interface RouteDataQuery {
  prefetch: (queryClient: RoutePrefetchClient) => void;
  queryKey: readonly unknown[];
  staleTime?: unknown;
}

function routeDataQuery<
  QueryFnData,
  QueryError,
  QueryData,
  PrefetchQueryKey extends readonly unknown[],
>(
  options: Parameters<
    typeof prefetchRouteQuery<
      QueryFnData,
      QueryError,
      QueryData,
      PrefetchQueryKey
    >
  >[1]
) {
  return {
    prefetch: (queryClient) => {
      prefetchRouteQuery(queryClient, options).catch(captureException);
    },
    queryKey: options.queryKey,
    staleTime: options.staleTime,
  } satisfies RouteDataQuery;
}

function databaseSummaryQueries({
  databaseId,
  instanceId,
  transport,
}: DatabaseRouteParams & { transport: Transport }) {
  return [
    routeDataQuery(
      selectedDatabaseQueryOptions({
        databaseId,
        instanceId,
        transport,
      })
    ),
  ] satisfies RouteDataQuery[];
}

function createQueryOptionsForReadRows({
  databaseId,
  instanceId,
  schemaId,
  tableId,
  transport,
}: DatabaseRouteParams & {
  schemaId: string;
  tableId: string;
  transport: Transport;
}) {
  return createQueryOptions(
    readRows,
    create(ReadRowsRequestSchema, {
      cellValueMode: CellValueMode.PREVIEW,
      name: `instances/${instanceId}/databases/${databaseId}/schemas/${schemaId}/tables/${tableId}`,
      pageSize: 50,
      rowCountMode: RowCountMode.ESTIMATE,
    }),
    { transport }
  );
}

export function instanceRouteDataQueries({
  instanceId,
  transport,
}: InstanceRouteParams & { transport: Transport }) {
  return [
    routeDataQuery(listAllInstancesQueryOptions({ transport })),
    routeDataQuery(selectedInstanceQueryOptions({ instanceId, transport })),
    routeDataQuery(
      listAllDatabasesQueryOptions({
        input: databasesForInstanceQueryInput(instanceId),
        transport,
      })
    ),
  ] satisfies RouteDataQuery[];
}

export function databaseRouteDataQueries({
  databaseId,
  instanceId,
  transport,
}: DatabaseRouteParams & { transport: Transport }) {
  return databaseSummaryQueries({ databaseId, instanceId, transport });
}

export function extensionRouteDataQueries({
  databaseId,
  instanceId,
  transport,
}: DatabaseRouteParams & { transport: Transport }) {
  return [
    ...databaseSummaryQueries({ databaseId, instanceId, transport }),
    routeDataQuery(
      listAllExtensionsQueryOptions({
        input: extensionsForDatabaseQueryInput({ databaseId, instanceId }),
        transport,
      })
    ),
  ] satisfies RouteDataQuery[];
}

export function explorerRouteDataQueries({
  databaseId,
  instanceId,
  search,
  transport,
}: DatabaseRouteParams & {
  search: ExplorerRouteSearch;
  transport: Transport;
}) {
  const queries: RouteDataQuery[] = [
    ...databaseSummaryQueries({ databaseId, instanceId, transport }),
  ];

  if (!isNonEmptyString(search.schema)) {
    return queries;
  }

  if (search.category !== "tables" || !isNonEmptyString(search.name)) {
    return queries;
  }

  const tableDetailQueries = tableDetailQueryOptions({
    databaseId,
    instanceId,
    schemaId: search.schema,
    tableId: search.name,
    transport,
  });

  const [columnsQuery] = tableDetailQueries;

  queries.push(
    routeDataQuery(columnsQuery),
    routeDataQuery({
      ...createQueryOptionsForReadRows({
        databaseId,
        instanceId,
        schemaId: search.schema,
        tableId: search.name,
        transport,
      }),
      ...RESOURCE_QUERY_OPTIONS.tableRows,
    })
  );

  return queries;
}

export function prefetchRouteData(
  context: RouteDataContext,
  queries: RouteDataQuery[]
) {
  for (const query of queries) {
    query.prefetch(context.queryClient);
  }
}
