import type { CatalogSyncMetadata } from "@/protogen/querylane/console/v1alpha1/catalog_sync_pb";

const queryPages = <Page>(data: { pages: Page[] } | undefined) =>
  data?.pages ?? [];

const latestCatalogSyncMetadata = (
  data:
    | { pages: { syncMetadata?: CatalogSyncMetadata | undefined }[] }
    | undefined
) => data?.pages.at(-1)?.syncMetadata;

export { latestCatalogSyncMetadata, queryPages };
