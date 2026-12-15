import { create, isMessage } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import { createQueryOptions } from "@connectrpc/connect-query-core";
import type { QueryClient } from "@tanstack/react-query";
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
import { observeTask } from "@/lib/background-task";
import { captureException } from "@/lib/diagnostics";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildTableName } from "@/lib/resources/names";
import type { RoutePrefetchClient } from "@/lib/routes/prefetch";
import { prefetchRouteQuery } from "@/lib/routes/prefetch";
import { isNonEmptyString } from "@/lib/value-guards";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import { GetConsoleConfigResponseSchema } from "@/protogen/querylane/console/v1alpha1/console_pb";
import { getConsoleConfig } from "@/protogen/querylane/console/v1alpha1/console-ConsoleService_connectquery";
import {
  CellValueMode,
  ReadRowsRequestSchema,
  RowCountMode,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { readRows } from "@/protogen/querylane/console/v1alpha1/table_data-TableDataService_connectquery";

interface RouteDataContext {
  queryClient: QueryClient;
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
  permissions: readonly Permission[];
  prefetch: (queryClient: RoutePrefetchClient) => void;
}

const routeDataQuery = <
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
  >[1],
  ...permissions: [Permission, ...Permission[]]
) =>
  ({
    permissions,
    prefetch: (queryClient) => {
      observeTask(prefetchRouteQuery(queryClient, options), captureException);
    },
  }) satisfies RouteDataQuery;

const databaseSummaryQueries = ({
  databaseId,
  instanceId,
  transport,
}: DatabaseRouteParams & { transport: Transport }) =>
  [
    routeDataQuery(
      selectedDatabaseQueryOptions({
        databaseId,
        instanceId,
        transport,
      }),
      Permission.CATALOG_READ
    ),
  ] satisfies RouteDataQuery[];

const createQueryOptionsForReadRows = ({
  databaseId,
  instanceId,
  schemaId,
  tableId,
  transport,
}: DatabaseRouteParams & {
  schemaId: string;
  tableId: string;
  transport: Transport;
}) =>
  createQueryOptions(
    readRows,
    create(ReadRowsRequestSchema, {
      cellValueMode: CellValueMode.PREVIEW,
      name: buildTableName({ instanceId, databaseId, schemaId, tableId }),
      pageSize: 50,
      rowCountMode: RowCountMode.ESTIMATE,
    }),
    { transport }
  );

export const instanceRouteDataQueries = ({
  instanceId,
  transport,
}: InstanceRouteParams & { transport: Transport }) =>
  [
    routeDataQuery(
      listAllInstancesQueryOptions({ transport }),
      Permission.INSTANCES_READ
    ),
    routeDataQuery(
      selectedInstanceQueryOptions({ instanceId, transport }),
      Permission.INSTANCES_READ
    ),
    routeDataQuery(
      listAllDatabasesQueryOptions({
        input: databasesForInstanceQueryInput(instanceId),
        transport,
      }),
      Permission.CATALOG_READ
    ),
  ] satisfies RouteDataQuery[];

export const databaseRouteDataQueries = ({
  databaseId,
  instanceId,
  transport,
}: DatabaseRouteParams & { transport: Transport }) =>
  databaseSummaryQueries({ databaseId, instanceId, transport });

export const extensionRouteDataQueries = ({
  databaseId,
  instanceId,
  transport,
}: DatabaseRouteParams & { transport: Transport }) =>
  [
    ...databaseSummaryQueries({ databaseId, instanceId, transport }),
    routeDataQuery(
      listAllExtensionsQueryOptions({
        input: extensionsForDatabaseQueryInput({ databaseId, instanceId }),
        transport,
      }),
      Permission.EXTENSIONS_READ
    ),
  ] satisfies RouteDataQuery[];

export const explorerRouteDataQueries = ({
  databaseId,
  instanceId,
  search,
  transport,
}: DatabaseRouteParams & {
  search: ExplorerRouteSearch;
  transport: Transport;
}) => {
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
    routeDataQuery(columnsQuery, Permission.CATALOG_READ),
    routeDataQuery(
      {
        ...createQueryOptionsForReadRows({
          databaseId,
          instanceId,
          schemaId: search.schema,
          tableId: search.name,
          transport,
        }),
        ...RESOURCE_QUERY_OPTIONS.tableRows,
      },
      Permission.CATALOG_READ,
      Permission.DATA_READ
    )
  );

  return queries;
};

export const prefetchRouteData = (
  context: RouteDataContext,
  queries: RouteDataQuery[]
) => {
  const { queryClient, transport } = context;

  const { queryKey } = createQueryOptions(getConsoleConfig, undefined, {
    transport,
  });

  const config = queryClient.getQueryState(queryKey);

  if (
    config?.status !== "success" ||
    !isMessage(config.data, GetConsoleConfigResponseSchema)
  ) {
    return;
  }

  const granted = new Set(config.data.effectivePermissions);

  for (const query of queries) {
    if (query.permissions.every((permission) => granted.has(permission))) {
      query.prefetch(queryClient);
    }
  }
};
