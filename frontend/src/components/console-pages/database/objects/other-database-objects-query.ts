import { useTransport } from "@connectrpc/connect-query";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  fetchOtherDatabaseObjectsSummary,
  fetchOtherObjectsBrowsePage,
  hasCronJobsTable,
  type OtherObjectsBrowsePage,
} from "@/components/console-pages/database/objects/catalog-fetchers";
import type { OtherObjectCategory } from "@/components/console-pages/database/objects/database-object-categories";
import {
  executeRows,
  type OtherObjectsRowExecutor,
} from "@/components/console-pages/database/objects/execute-catalog-query";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildDatabaseName } from "@/lib/resources/names";

interface DatabaseScopeInput {
  databaseId: string;
  instanceId: string;
}

function useRowExecutor() {
  const transport = useTransport();

  return (({ parent, rowLimit, statement }) =>
    executeRows({
      parent,
      rowLimit,
      statement,
      transport,
    })) satisfies OtherObjectsRowExecutor;
}

function useOtherDatabaseObjectsSummaryQuery({
  databaseId,
  instanceId,
}: DatabaseScopeInput) {
  const execute = useRowExecutor();
  const parent = buildDatabaseName(instanceId, databaseId);

  return useQuery({
    enabled: Boolean(databaseId && instanceId),
    queryFn: () => fetchOtherDatabaseObjectsSummary({ execute, parent }),
    queryKey: ["console", "database", "other-objects", parent] as const,
    ...RESOURCE_QUERY_OPTIONS.schemaList,
  });
}

function useOtherObjectsBrowseQuery({
  category,
  databaseId,
  instanceId,
  search,
}: DatabaseScopeInput & {
  category: OtherObjectCategory;
  search: string;
}) {
  const execute = useRowExecutor();
  const parent = buildDatabaseName(instanceId, databaseId);
  const enabled = Boolean(databaseId && instanceId);

  const cronProbe = useQuery({
    enabled: enabled && category === "cronJobs",
    queryFn: () => hasCronJobsTable({ execute, parent }),
    queryKey: ["console", "database", "has-cron-jobs", parent] as const,
    ...RESOURCE_QUERY_OPTIONS.schemaList,
  });

  const cronProbeSettled =
    category !== "cronJobs" ||
    cronProbe.data !== undefined ||
    cronProbe.isError;

  return useInfiniteQuery({
    enabled: enabled && cronProbeSettled,
    queryFn: ({ pageParam }) =>
      fetchOtherObjectsBrowsePage({
        afterSortKey: pageParam || undefined,
        category,
        cronJobsAvailable: cronProbe.data,
        execute,
        parent,
        search: search || undefined,
      }),
    initialPageParam: "",
    getNextPageParam: (lastPage: OtherObjectsBrowsePage) =>
      lastPage.hasMore ? (lastPage.objects.at(-1)?.sortKey ?? null) : null,
    queryKey: [
      "console",
      "database",
      "other-objects-browse",
      parent,
      category,
      search,
    ] as const,
    ...RESOURCE_QUERY_OPTIONS.schemaList,
  });
}

export { useOtherDatabaseObjectsSummaryQuery, useOtherObjectsBrowseQuery };
