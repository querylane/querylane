import type { CategoryKey } from "@/features/data-explorer/catalog/categories";
import { isCategoryKey } from "@/features/data-explorer/catalog/categories";
import type { Selection } from "@/features/data-explorer/catalog/resource-selection";
import type { DataExplorerSearch } from "@/features/data-explorer/data-explorer-route-search";
import { isTableDetailTab } from "@/features/data-explorer/explorer-table-detail/tab";
import { isSchemaDetailTab } from "@/features/data-explorer/schema/detail-tab";
import { isNonEmptyString } from "@/lib/value-guards";
import type { CatalogSyncMetadata } from "@/protogen/querylane/console/v1alpha1/catalog_sync_pb";
import { CatalogSyncStatus } from "@/protogen/querylane/console/v1alpha1/catalog_sync_pb";

const parseCategory = (value: string | undefined) =>
  isNonEmptyString(value) && isCategoryKey(value) ? value : undefined;

const selectionFromSearch = (search: DataExplorerSearch) => {
  const category = parseCategory(search.category);

  if (category && typeof search.name === "string" && search.name.length > 0) {
    return {
      category,
      kind: "resource",
      name: search.name,
    } satisfies Selection;
  }

  return { kind: "schema" } satisfies Selection;
};

const buildExplorerSearch = (
  previous: DataExplorerSearch,
  patch: {
    category?: CategoryKey | undefined;
    name?: string | undefined;
    q?: string | undefined;
    schema?: string | undefined;
    tab?: string | undefined;
  }
) => ({ ...previous, ...patch }) satisfies DataExplorerSearch;

const normalizeExplorerDetailTab = ({
  hasResourceSelection,
  hasTableSelection,
  tab,
}: {
  hasResourceSelection: boolean;
  hasTableSelection: boolean;
  tab: DataExplorerSearch["tab"];
}) => {
  const hasNonDefaultTableTab =
    hasTableSelection && isTableDetailTab(tab) && tab !== "data";

  const hasNonDefaultSchemaTab =
    !hasResourceSelection && isSchemaDetailTab(tab) && tab !== "objects";

  return hasNonDefaultTableTab || hasNonDefaultSchemaTab ? tab : undefined;
};

const normalizeExplorerSearch = (search: DataExplorerSearch) => {
  const category = parseCategory(search.category);
  const hasResourceSelection = Boolean(category && search.name);
  const hasTableSelection = Boolean(category === "tables" && search.name);

  const normalized: DataExplorerSearch = {
    category: undefined,
    name: undefined,
    q: undefined,
    schema: undefined,
    tab: undefined,
  };

  if (isNonEmptyString(search.q?.trim())) {
    normalized.q = search.q;
  }

  if (isNonEmptyString(search.schema)) {
    normalized.schema = search.schema;
  }

  if (hasResourceSelection) {
    normalized.category = category;
    normalized.name = search.name;
  }

  normalized.tab = normalizeExplorerDetailTab({
    hasResourceSelection,
    hasTableSelection,
    tab: search.tab,
  });

  return normalized;
};

const isExplorerSearchNormalized = (search: DataExplorerSearch) => {
  const normalized = normalizeExplorerSearch(search);

  return (
    normalized.category === search.category &&
    normalized.name === search.name &&
    normalized.q === search.q &&
    normalized.schema === search.schema &&
    normalized.tab === search.tab
  );
};

interface CatalogSyncNotice {
  message: string;
  tone: "info" | "warning";
}

const catalogSyncNotice = (metadata: CatalogSyncMetadata | undefined) => {
  if (!metadata) {
    return null;
  }

  if (metadata.syncStatus === CatalogSyncStatus.ERROR) {
    return {
      message: metadata.syncError || "Showing cached catalog. Refresh failed.",
      tone: "warning",
    } satisfies CatalogSyncNotice | null;
  }

  if (metadata.syncStatus === CatalogSyncStatus.SYNCING && metadata.isStale) {
    return {
      message: "Refreshing catalog. Showing cached results.",
      tone: "info",
    } satisfies CatalogSyncNotice | null;
  }

  if (metadata.syncStatus === CatalogSyncStatus.NEVER_SYNCED) {
    return {
      message: "Catalog sync has not completed yet.",
      tone: "info",
    } satisfies CatalogSyncNotice | null;
  }

  return null;
};

export {
  buildExplorerSearch,
  catalogSyncNotice,
  isExplorerSearchNormalized,
  normalizeExplorerSearch,
  selectionFromSearch,
};
