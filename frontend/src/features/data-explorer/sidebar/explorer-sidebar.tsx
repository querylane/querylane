"use client";

import { Search, TriangleExclamationPoint, X } from "lucide-react";
import { Button } from "@/components/querylane-ui/buttons/button";
import { Input } from "@/components/querylane-ui/forms/input";
import { RetryActionButton } from "@/components/section-feedback/retry-action-button";
import { SearchEmptyState } from "@/components/section-feedback/search-empty-state";
import {
  CATEGORY_ORDER,
  type CategoryKey,
} from "@/features/data-explorer/catalog/categories";
import type { SchemaSummary } from "@/features/data-explorer/catalog/items";
import type {
  ResourceItem,
  Selection,
} from "@/features/data-explorer/catalog/resource-selection";
import { matchesQuery } from "@/features/data-explorer/catalog/search-match";
import { CatalogSyncNotice } from "@/features/data-explorer/catalog/sync-notice";
import type { catalogSyncNotice } from "@/features/data-explorer/use-data-explorer-state";
import type { CategoryPaginationState } from "./items";
import { ObjectTreeList } from "./object-tree";
import { SchemaLoadingRows } from "./row";

function anySchemaNameMatches(schemas: SchemaSummary[], query: string) {
  return (
    query.trim().length > 0 &&
    schemas.some((schema) => matchesQuery(schema.name, query))
  );
}

function schemaEmptyMessage({
  schemaSelectionError,
  schemasLoading,
}: {
  schemaSelectionError: unknown;
  schemasLoading: boolean;
}) {
  if (schemasLoading) {
    return "Loading schemas…";
  }

  if (Boolean(schemaSelectionError)) {
    return "Schema not found.";
  }

  return "No schemas";
}

function hasVisibleCategoryResource({
  categoryPagination,
  itemsByCategory,
}: {
  categoryPagination: Record<CategoryKey | "schemas", CategoryPaginationState>;
  itemsByCategory: Record<CategoryKey, ResourceItem[]> | null;
}) {
  if (itemsByCategory === null) {
    return false;
  }

  return CATEGORY_ORDER.some((category) => {
    const pagination = categoryPagination[category];

    return (
      itemsByCategory[category].length > 0 ||
      pagination.hasNextPage ||
      pagination.isFetchingNextPage
    );
  });
}

function hasResourceLoadingState(
  categoryPagination: Record<CategoryKey | "schemas", CategoryPaginationState>
) {
  return CATEGORY_ORDER.some(
    (category) => categoryPagination[category].isLoading === true
  );
}

function shouldShowSearchEmptyState({
  activeSchema,
  hasResourceLoadError,
  hasResourceLoading,
  hasVisibleResource,
  itemsByCategory,
  query,
}: {
  activeSchema: SchemaSummary | null;
  hasResourceLoadError: boolean;
  hasResourceLoading: boolean;
  hasVisibleResource: boolean;
  itemsByCategory: Record<CategoryKey, ResourceItem[]> | null;
  query: string;
}) {
  return (
    activeSchema !== null &&
    itemsByCategory !== null &&
    query.trim().length > 0 &&
    !hasResourceLoadError &&
    !hasResourceLoading &&
    !hasVisibleResource
  );
}

function SchemaEmptyPanel({
  activeSchema,
  schemaSelectionError,
  schemasLoading,
}: {
  activeSchema: SchemaSummary | null;
  schemaSelectionError: unknown;
  schemasLoading: boolean;
}) {
  if (activeSchema) {
    return null;
  }

  if (schemasLoading) {
    return <SchemaLoadingRows />;
  }

  return (
    <p className="px-3 py-6 text-center text-sm text-muted-foreground">
      {schemaEmptyMessage({ schemaSelectionError, schemasLoading })}
    </p>
  );
}

function hasExplorerResourceLoadError(
  tablesError: unknown,
  viewsError: unknown
) {
  return tablesError !== null || viewsError !== null;
}

function SidebarResourceError({
  activeSchema,
  error,
  label,
  onRetry,
}: {
  activeSchema: SchemaSummary | null;
  error: unknown;
  label: string;
  onRetry: () => Promise<unknown>;
}) {
  if (!(activeSchema && Boolean(error))) {
    return null;
  }

  return (
    <div className="mx-2 mb-2 flex flex-col gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-2.5 text-sm">
      <div className="flex items-start gap-2 text-destructive">
        <TriangleExclamationPoint
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0"
        />
        <span>{`Failed to load ${label}.`}</span>
      </div>
      <RetryActionButton
        className="self-start"
        label="Retry"
        onRetry={onRetry}
        size="xs"
        variant="outline"
      />
    </div>
  );
}

function ExplorerSidebar({
  activeSchema,
  expandedCategories,
  itemsByCategory,
  categoryPagination,
  onLoadMoreCategory,
  onLoadMoreSchemas,
  onRetryTables,
  onRetryViews,
  onSelectResource,
  onSelectSchema,
  query,
  schemaSelectionError,
  schemasLoading,
  schemasSyncNotice,
  schemas,
  selection,
  setExpandedCategories,
  setQuery,
  tablesError,
  tablesSyncNotice,
  viewsError,
}: {
  activeSchema: SchemaSummary | null;
  expandedCategories: Set<CategoryKey>;
  itemsByCategory: Record<CategoryKey, ResourceItem[]> | null;
  categoryPagination: Record<CategoryKey | "schemas", CategoryPaginationState>;
  onLoadMoreCategory: (category: CategoryKey) => void;
  onLoadMoreSchemas: () => void;
  onRetryTables: () => Promise<unknown>;
  onRetryViews: () => Promise<unknown>;
  onSelectResource: (category: CategoryKey, name: string) => void;
  onSelectSchema: (schema: SchemaSummary) => void;
  query: string;
  schemaSelectionError: unknown;
  schemasLoading: boolean;
  schemasSyncNotice: ReturnType<typeof catalogSyncNotice>;
  schemas: SchemaSummary[];
  selection: Selection;
  setExpandedCategories: (
    update: (prev: Set<CategoryKey>) => Set<CategoryKey>
  ) => void;
  setQuery: (value: string) => void;
  tablesError: unknown;
  tablesSyncNotice: ReturnType<typeof catalogSyncNotice>;
  viewsError: unknown;
}) {
  const hasVisibleResource = hasVisibleCategoryResource({
    categoryPagination,
    itemsByCategory,
  });

  const hasResourceLoadError = hasExplorerResourceLoadError(
    tablesError,
    viewsError
  );

  const hasResourceLoading = hasResourceLoadingState(categoryPagination);
  const hasSchemaNameMatch = anySchemaNameMatches(schemas, query);

  const showSearchEmptyState =
    shouldShowSearchEmptyState({
      activeSchema,
      hasResourceLoadError,
      hasResourceLoading,
      hasVisibleResource,
      itemsByCategory,
      query,
    }) && !hasSchemaNameMatch;

  const showObjectTree = schemas.length > 0 && !showSearchEmptyState;

  return (
    <aside
      aria-label="Database objects"
      className="@container/object-browser flex size-full min-h-0 flex-1 flex-col"
    >
      <div className="flex flex-col gap-1.5 px-2 pt-2 pb-1.5 @max-[14rem]/object-browser:px-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-7"
            onValueChange={(value) => {
              setQuery(value);
            }}
            placeholder="Filter…"
            presentation="search-clearable"
            value={query}
          />
          {query ? (
            <Button
              aria-label="Clear filter"
              className="absolute top-1/2 right-1.5 size-5 -translate-y-1/2"
              onClick={() => {
                setQuery("");
              }}
              presentation="unpadded"
              size="icon"
              variant="ghost"
            >
              <X className="size-3" />
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col p-1.5">
        {schemasSyncNotice ? (
          <CatalogSyncNotice notice={schemasSyncNotice} surface="sidebar" />
        ) : null}

        <SchemaEmptyPanel
          activeSchema={activeSchema}
          schemaSelectionError={schemaSelectionError}
          schemasLoading={schemasLoading}
        />

        <SidebarResourceError
          activeSchema={activeSchema}
          error={tablesError}
          label="tables"
          onRetry={onRetryTables}
        />
        <SidebarResourceError
          activeSchema={activeSchema}
          error={viewsError}
          label="views"
          onRetry={onRetryViews}
        />

        {activeSchema && tablesSyncNotice ? (
          <CatalogSyncNotice notice={tablesSyncNotice} surface="sidebar" />
        ) : null}

        {showObjectTree ? (
          <ObjectTreeList
            activeSchema={activeSchema}
            categoryPagination={categoryPagination}
            expandedCategories={expandedCategories}
            itemsByCategory={itemsByCategory}
            onLoadMoreCategory={onLoadMoreCategory}
            onLoadMoreSchemas={onLoadMoreSchemas}
            onSelectResource={onSelectResource}
            onSelectSchema={onSelectSchema}
            query={query}
            resourcesLoading={hasResourceLoading && !hasVisibleResource}
            schemas={schemas}
            selection={selection}
            setExpandedCategories={setExpandedCategories}
          />
        ) : null}
        {showSearchEmptyState ? (
          <SearchEmptyState resourceName="database objects" />
        ) : null}
      </div>
    </aside>
  );
}

export { ExplorerSidebar };
