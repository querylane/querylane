import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { CategoryKey } from "@/features/data-explorer/catalog/categories";
import { buildNameContainsFilter } from "@/features/data-explorer/catalog/filter";
import type { SchemaSummary } from "@/features/data-explorer/catalog/items";
import {
  itemsByCategory,
  useExplorerResourceState,
  useExplorerSchemaState,
  useSchemaOverviewState,
  viewListItems,
} from "@/features/data-explorer/catalog/queries";
import { latestCatalogSyncMetadata } from "@/features/data-explorer/catalog/query-pages";
import { selectedResourceQueryError } from "@/features/data-explorer/catalog/selected-resource";
import type { TableListSort } from "@/features/data-explorer/catalog/table-list-sort";
import { DEFAULT_TABLE_LIST_SORT } from "@/features/data-explorer/catalog/table-list-sort";
import type { DataExplorerSearch } from "@/features/data-explorer/data-explorer-route-search";
import type { TableDetailTab } from "@/features/data-explorer/explorer-table-detail/tab";
import { isTableDetailTab } from "@/features/data-explorer/explorer-table-detail/tab";
import type { SchemaDetailTab } from "@/features/data-explorer/schema/detail-tab";
import { isSchemaDetailTab } from "@/features/data-explorer/schema/detail-tab";
import {
  buildExplorerSearch,
  catalogSyncNotice,
  selectionFromSearch,
} from "@/features/data-explorer/use-data-explorer-state";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useDb } from "@/lib/database/context-state";
import { handleQueryActionError } from "@/lib/query/action-errors";
import { createResourceLoader } from "@/lib/resources/loader";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";

const EXPLORER_SEARCH_DEBOUNCE_MS = 200;

const useDataExplorerPageController = ({
  databaseId,
  instanceId,
  search,
}: {
  databaseId: string;
  instanceId: string;
  search: DataExplorerSearch;
}) => {
  const navigate = useNavigate({
    from: "/instances/$instanceId/databases/$databaseId/explorer",
  });

  const { selectedDatabase } = useDb();

  const [queryState, setQueryState] = useState(() => ({
    source: search.q,
    value: search.q ?? "",
  }));

  if (queryState.source !== search.q) {
    setQueryState({ source: search.q, value: search.q ?? "" });
  }

  const query =
    queryState.source === search.q ? queryState.value : (search.q ?? "");

  const setQuery = (value: string) => {
    setQueryState({ source: search.q, value });
  };

  const [tableListSort, setTableListSort] = useState<TableListSort>(
    DEFAULT_TABLE_LIST_SORT
  );

  const debouncedQuery = useDebouncedValue(query, EXPLORER_SEARCH_DEBOUNCE_MS);

  const [expandedCategories, setExpandedCategories] = useState<
    Set<CategoryKey>
  >(() => new Set<CategoryKey>(["tables", "views"]));

  const {
    activeSchema,
    schemas,
    schemaSearchNeedsReset,
    schemasQuery,
    selectedSchemaError,
  } = useExplorerSchemaState({ databaseId, instanceId, search });

  const activeSchemaName = activeSchema?.name;

  const selection = selectionFromSearch(search);
  const listFilter = buildNameContainsFilter(debouncedQuery);

  const resourceState = useExplorerResourceState({
    activeSchema,
    databaseId,
    debouncedQuery,
    instanceId,
    listFilter,
    selection,
    tableListSort,
  });

  const overviewState = useSchemaOverviewState({
    activeSchema,
    databaseId,
    instanceId,
    selection,
  });

  const {
    rawTables,
    rawViews,
    selectedTableQuery,
    selectedViewQuery,
    tables,
    tablesQuery,
    views,
    viewsQuery,
  } = resourceState;

  const updateSearch = (
    patch: ExplorerSearchPatch,
    options?: { replace?: boolean }
  ) => {
    handleNavigationResult(
      navigate({
        params: { databaseId, instanceId },
        replace: options?.replace === true,
        search: (previous) => buildExplorerSearch(previous, patch),
        to: "/instances/$instanceId/databases/$databaseId/explorer",
      }),
      { area: "data-explorer.search" }
    );
  };

  const flushSidebarSearchToUrl = function flushSidebarSearchToUrl() {
    const nextQuery = debouncedQuery.trim() ? debouncedQuery : undefined;

    if (nextQuery === search.q) {
      return;
    }

    handleNavigationResult(
      navigate({
        params: { databaseId, instanceId },
        replace: true,
        search: (previous) =>
          buildExplorerSearch(previous, {
            q: nextQuery,
          }),
        to: "/instances/$instanceId/databases/$databaseId/explorer",
      }),
      { area: "data-explorer.sidebar-search" }
    );
  };

  useEffect(flushSidebarSearchToUrl, [
    databaseId,
    debouncedQuery,
    instanceId,
    navigate,
    search.q,
  ]);

  const replaceStaleSchemaSearch = function replaceStaleSchemaSearch() {
    if (
      !(
        schemaSearchNeedsReset &&
        typeof activeSchemaName === "string" &&
        activeSchemaName.length > 0
      )
    ) {
      return;
    }

    handleNavigationResult(
      navigate({
        params: { databaseId, instanceId },
        replace: true,
        search: (previous) =>
          buildExplorerSearch(previous, {
            category: undefined,
            name: undefined,
            schema: activeSchemaName,
            tab: undefined,
          }),
        to: "/instances/$instanceId/databases/$databaseId/explorer",
      }),
      { area: "data-explorer.schema-search" }
    );
  };

  useEffect(replaceStaleSchemaSearch, [
    activeSchemaName,
    databaseId,
    instanceId,
    navigate,
    schemaSearchNeedsReset,
  ]);

  const onRetryTables = async () =>
    await runExplorerQueryAction(tablesQuery.refetch, {
      action: "retry",
      area: "data-explorer.tables",
    });

  const onRetryViews = async () =>
    await runExplorerQueryAction(viewsQuery.refetch, {
      action: "retry",
      area: "data-explorer.views",
    });

  return {
    activeSchema,
    databaseId,
    databaseLabel: selectedDatabase?.name ?? databaseId,
    expandedCategories,
    instanceId,
    itemsByCategory: itemsByCategory(activeSchema, tables, views),
    onLoadMoreCategory: async (category: CategoryKey) => {
      const context = {
        action: "load-more",
        area: `data-explorer.${category}`,
      } satisfies Parameters<typeof handleQueryActionError>[1];

      return category === "tables"
        ? await runExplorerQueryAction(tablesQuery.fetchNextPage, context)
        : await runExplorerQueryAction(viewsQuery.fetchNextPage, context);
    },
    onLoadMoreSchemas: async () =>
      await runExplorerQueryAction(schemasQuery.fetchNextPage, {
        action: "load-more",
        area: "data-explorer.schemas",
      }),
    onRetryTables,
    onRetryViews,
    onSchemaTabChange: (next: SchemaDetailTab) => {
      updateSearch({ tab: next === "objects" ? undefined : next });
    },
    onSelectResource: (category: CategoryKey, name: string) => {
      updateSearch({
        category,
        name,
        schema: activeSchemaName,
        tab:
          category === "tables" && isTableDetailTab(search.tab)
            ? search.tab
            : undefined,
      });
    },
    onSelectSchema: (schema: SchemaSummary) => {
      updateSearch({
        category: undefined,
        name: undefined,
        schema: schema.name,
        tab: isSchemaDetailTab(search.tab) ? search.tab : undefined,
      });
    },
    onSelectSchemaOverview: () => {
      updateSearch({
        category: undefined,
        name: undefined,
        schema: activeSchemaName,
        tab: isSchemaDetailTab(search.tab) ? search.tab : undefined,
      });
    },
    onSelectTableInSchema: (schemaName: string, name: string) => {
      updateSearch({
        category: "tables",
        name,
        schema: schemaName,
        tab: undefined,
      });
    },
    onTableListSortChange: setTableListSort,
    onTableTabChange: (next: TableDetailTab) => {
      updateSearch({ tab: next === "data" ? undefined : next });
    },
    query,
    rawTables,
    rawViews,
    schemaOverview: {
      hasMoreTables: overviewState.tablesQuery.hasNextPage,
      hasMoreViews: overviewState.viewsQuery.hasNextPage,
      rawTables: overviewState.rawTables,
      rawViews: overviewState.rawViews,
      tables: overviewState.tables,
      tablesError: overviewState.tablesQuery.error,
      tablesLoading: overviewState.tablesQuery.isLoading,
      tablesSyncNotice: catalogSyncNotice(
        latestCatalogSyncMetadata(overviewState.tablesQuery.data)
      ),
      views: viewListItems(overviewState.views),
      viewsError: overviewState.viewsQuery.error,
      viewsLoading: overviewState.viewsQuery.isLoading,
    },
    schemaPageStateProps: {
      ...createResourceLoader(schemasQuery, "data-explorer.schemas")
        .pageStateProps,
      hasData:
        createResourceLoader(schemasQuery, "data-explorer.schemas")
          .pageStateProps.hasData && !schemasQuery.error,
    },
    schemaSelectionError: selectedSchemaError,
    schemas,
    schemasPagination: {
      hasNextPage: schemasQuery.hasNextPage,
      isFetchingNextPage: schemasQuery.isFetchingNextPage,
    },
    schemasSyncNotice: catalogSyncNotice(
      latestCatalogSyncMetadata(schemasQuery.data)
    ),
    schemaTab: isSchemaDetailTab(search.tab) ? search.tab : "objects",
    selectedResourceError:
      selectedSchemaError ??
      selectedResourceQueryError({
        selectedTableError: selectedTableQuery.error,
        selectedViewError: selectedViewQuery.error,
        selection,
      }),
    selection,
    setExpandedCategories,
    setQuery,
    tableListSort,
    tablesError: tablesQuery.error,
    tablesPagination: {
      hasNextPage: tablesQuery.hasNextPage,
      isFetchingNextPage: tablesQuery.isFetchingNextPage,
      isLoading: tablesQuery.isLoading,
    },
    tablesSyncNotice: catalogSyncNotice(
      latestCatalogSyncMetadata(tablesQuery.data)
    ),
    tableTab: search.tab,
    viewsError: viewsQuery.error,
    viewsPagination: {
      hasNextPage: viewsQuery.hasNextPage,
      isFetchingNextPage: viewsQuery.isFetchingNextPage,
      isLoading: viewsQuery.isLoading,
    },
  };
};

const runExplorerQueryAction = async <Result>(
  action: () => Promise<Result>,
  context: Parameters<typeof handleQueryActionError>[1]
) => {
  let result: Result | undefined;

  try {
    result = await action();
  } catch (error) {
    handleQueryActionError(error, context);
  }

  return result;
};

interface ExplorerSearchPatch {
  category?: CategoryKey | undefined;
  name?: string | undefined;
  q?: string | undefined;
  schema?: string | undefined;
  tab?: SchemaDetailTab | TableDetailTab | undefined;
}

export { useDataExplorerPageController };
