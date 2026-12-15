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

const metadataLastFetchedLabel = (queries: RefreshableMetadataQuery[]) =>
  formatLastFetchedLabel(
    queries.length === 0
      ? 0
      : Math.min(...queries.map((query) => query.dataUpdatedAt))
  );

const deriveMetadataToolbar = (queries: RefreshableMetadataQuery[]) =>
  ({
    handleRefresh: async () =>
      await Promise.all(queries.map(async (query) => await query.refetch())),
    handleRetry: async () =>
      await Promise.all(queries.map(async (query) => await query.refetch())),
    isRefreshing: queries.some((query) => query.isFetching),
    lastFetchedLabel: metadataLastFetchedLabel(queries),
  }) satisfies MetadataToolbar;

export type { MetadataToolbar };

export { deriveMetadataToolbar, metadataLastFetchedLabel };
