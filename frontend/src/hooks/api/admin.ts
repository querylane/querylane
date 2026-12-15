import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import {
  useQuery as useConnectQuery,
  useTransport,
} from "@connectrpc/connect-query";
import type { InfiniteData } from "@tanstack/react-query";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  ADMIN_OPS_REFETCH_INTERVALS,
  RESOURCE_QUERY_OPTIONS,
} from "@/lib/query/policy";
import type { ListAdminRunnerExecutionsResponse } from "@/protogen/querylane/console/v1alpha1/admin_pb";
import { AdminService } from "@/protogen/querylane/console/v1alpha1/admin_pb";
import {
  getMetricsStorageStats,
  listCatalogSyncStates,
  listReplicas,
} from "@/protogen/querylane/console/v1alpha1/admin-AdminService_connectquery";

const JOB_QUEUE_PAGE_SIZE = 50;
const SINGLE_PAGE_SIZE = 1000;

const fetchRunnerExecutionsPage = async (
  transport: Transport,
  filter: string,
  pageToken = ""
) => {
  const client = createClient(AdminService, transport);

  return await client.listAdminRunnerExecutions({
    ...(filter ? { filter } : {}),
    pageSize: JOB_QUEUE_PAGE_SIZE,
    pageToken,
  });
};

export const useListReplicasQuery = () =>
  useConnectQuery(
    listReplicas,
    { pageSize: SINGLE_PAGE_SIZE },
    {
      ...RESOURCE_QUERY_OPTIONS.adminOps,
      refetchInterval: ADMIN_OPS_REFETCH_INTERVALS.replicas,
    }
  );

export const useAdminRunnerExecutionsInfiniteQuery = (filter: string) => {
  const transport = useTransport();

  return useInfiniteQuery<
    ListAdminRunnerExecutionsResponse,
    Error,
    InfiniteData<ListAdminRunnerExecutionsResponse>,
    readonly ["admin", "runner-executions", "list-pages", string],
    string
  >({
    queryFn: async ({ pageParam }) =>
      await fetchRunnerExecutionsPage(transport, filter, pageParam),
    initialPageParam: "",
    getNextPageParam: (lastPage: ListAdminRunnerExecutionsResponse) =>
      lastPage.nextPageToken || undefined,
    queryKey: ["admin", "runner-executions", "list-pages", filter] as const,
    refetchInterval: ADMIN_OPS_REFETCH_INTERVALS.jobQueue,
    ...RESOURCE_QUERY_OPTIONS.adminOps,
  });
};

export const useListCatalogSyncStatesQuery = () =>
  useConnectQuery(
    listCatalogSyncStates,
    { pageSize: SINGLE_PAGE_SIZE },
    {
      ...RESOURCE_QUERY_OPTIONS.adminOps,
      refetchInterval: ADMIN_OPS_REFETCH_INTERVALS.catalogSync,
    }
  );

export const useGetMetricsStorageStatsQuery = () =>
  useConnectQuery(
    getMetricsStorageStats,
    {},
    {
      ...RESOURCE_QUERY_OPTIONS.adminOps,
      refetchInterval: ADMIN_OPS_REFETCH_INTERVALS.storage,
    }
  );

export { JOB_QUEUE_PAGE_SIZE };
