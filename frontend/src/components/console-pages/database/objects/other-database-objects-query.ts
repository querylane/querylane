import type { Transport } from "@connectrpc/connect";
import { useTransport } from "@connectrpc/connect-query";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { OtherObjectsBrowsePage } from "@/components/console-pages/database/objects/catalog-fetchers";
import {
  fetchOtherDatabaseObjectsSummary,
  fetchOtherObjectsBrowsePage,
  hasCronJobsTable,
} from "@/components/console-pages/database/objects/catalog-fetchers";
import type { OtherObjectCategory } from "@/components/console-pages/database/objects/database-object-categories";
import type { OtherObjectsRowExecutor } from "@/components/console-pages/database/objects/execute-catalog-query";
import { executeRows } from "@/components/console-pages/database/objects/execute-catalog-query";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildDatabaseName } from "@/lib/resources/names";

interface DatabaseScopeInput {
  databaseId: string;
  instanceId: string;
}

const rowExecutor = (transport: Transport, signal: AbortSignal) =>
  (async (input) =>
    await executeRows({
      ...input,
      signal,
      transport,
    })) satisfies OtherObjectsRowExecutor;

const useOtherDatabaseObjectsSummaryQuery = ({
  databaseId,
  instanceId,
}: DatabaseScopeInput) => {
  const transport = useTransport();
  const parent = buildDatabaseName(instanceId, databaseId);

  return useQuery({
    enabled: Boolean(databaseId && instanceId),
    queryFn: async ({ signal }) =>
      await fetchOtherDatabaseObjectsSummary({
        execute: rowExecutor(transport, signal),
        parent,
      }),
    queryKey: ["console", "database", "other-objects", parent] as const,
    ...RESOURCE_QUERY_OPTIONS.schemaList,
  });
};

const useOtherObjectsBrowseQuery = ({
  category,
  databaseId,
  instanceId,
  search,
}: DatabaseScopeInput & {
  category: OtherObjectCategory;
  search: string;
}) => {
  const transport = useTransport();
  const parent = buildDatabaseName(instanceId, databaseId);
  const enabled = Boolean(databaseId && instanceId);

  const cronProbe = useQuery({
    enabled: enabled && category === "cronJobs",
    queryFn: async ({ signal }) =>
      await hasCronJobsTable({
        execute: rowExecutor(transport, signal),
        parent,
      }),
    queryKey: ["console", "database", "has-cron-jobs", parent] as const,
    ...RESOURCE_QUERY_OPTIONS.schemaList,
  });

  const cronProbeSettled =
    category !== "cronJobs" ||
    cronProbe.data !== undefined ||
    cronProbe.isError;

  return useInfiniteQuery({
    enabled: enabled && cronProbeSettled,
    queryFn: async ({ pageParam, signal }) =>
      await fetchOtherObjectsBrowsePage({
        afterSortKey: pageParam || undefined,
        category,
        cronJobsAvailable: cronProbe.data,
        execute: rowExecutor(transport, signal),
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
};

export { useOtherDatabaseObjectsSummaryQuery, useOtherObjectsBrowseQuery };
