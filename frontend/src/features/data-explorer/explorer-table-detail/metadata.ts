import { formatLastFetchedLabel } from "@/features/data-explorer/last-fetched-label";

interface RefreshableMetadataQuery {
  dataUpdatedAt: number;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
}

interface MetadataToolbar {
  handleRefresh: () => Promise<unknown>;
  handleRetry: () => Promise<unknown>;
  isRefreshing: boolean;
  lastFetchedLabel: string;
}

const deriveMetadataToolbar = (queries: RefreshableMetadataQuery[]) => {
  const updatedTimes = queries.map((query) => query.dataUpdatedAt || 0);

  const dataUpdatedAt = updatedTimes.includes(0)
    ? 0
    : Math.min(...updatedTimes);

  return {
    handleRefresh: async () =>
      await Promise.all(queries.map(async (query) => await query.refetch())),
    handleRetry: async () =>
      await Promise.all(queries.map(async (query) => await query.refetch())),
    isRefreshing: queries.some((query) => query.isFetching),
    lastFetchedLabel: formatLastFetchedLabel(dataUpdatedAt),
  } satisfies MetadataToolbar;
};

export type { MetadataToolbar };

export { deriveMetadataToolbar };
