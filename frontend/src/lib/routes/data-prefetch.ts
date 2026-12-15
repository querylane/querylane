import type { Transport } from "@connectrpc/connect";
import type { QueryClient } from "@tanstack/react-query";
import { selectedDatabaseQueryOptions } from "@/hooks/api/database/detail";
import {
  extensionsForDatabaseQueryInput,
  listAllExtensionsQueryOptions,
} from "@/hooks/api/extension";
import { selectedInstanceQueryOptions } from "@/hooks/api/instance/detail";
import { listAllInstancesQueryOptions } from "@/hooks/api/instance/list";
import { tableColumnsQueryOptions } from "@/hooks/api/table/detail";
import { observeTask } from "@/lib/background-task";
import { captureException } from "@/lib/diagnostics";
import { readGrantedPermissions } from "@/lib/query/permissions";
import type { RoutePrefetchClient } from "@/lib/routes/prefetch";
import { prefetchRouteQuery } from "@/lib/routes/prefetch";
import { isNonEmptyString } from "@/lib/value-guards";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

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
  permission: Permission;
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
  permission: Permission
) =>
  ({
    permission,
    prefetch: (queryClient) => {
      observeTask(prefetchRouteQuery(queryClient, options), captureException);
    },
  }) satisfies RouteDataQuery;

export const databaseRouteDataQueries = ({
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
  ] satisfies RouteDataQuery[];

export const extensionRouteDataQueries = ({
  databaseId,
  instanceId,
  transport,
}: DatabaseRouteParams & { transport: Transport }) =>
  [
    ...databaseRouteDataQueries({ databaseId, instanceId, transport }),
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
  const queries = databaseRouteDataQueries({
    databaseId,
    instanceId,
    transport,
  });

  if (!isNonEmptyString(search.schema)) {
    return queries;
  }

  if (search.category !== "tables" || !isNonEmptyString(search.name)) {
    return queries;
  }

  const columns = tableColumnsQueryOptions({
    databaseId,
    instanceId,
    schemaId: search.schema,
    tableId: search.name,
    transport,
  });

  queries.push(routeDataQuery(columns, Permission.CATALOG_READ));

  return queries;
};

export const prefetchRouteData = (
  context: RouteDataContext,
  queries: RouteDataQuery[]
) => {
  const granted = new Set(readGrantedPermissions(context));

  for (const query of queries) {
    if (granted.has(query.permission)) {
      query.prefetch(context.queryClient);
    }
  }
};
