"use client";

import { create } from "@bufbuild/protobuf";
import { toast } from "@ui-sdk/react/toast";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { SortColumn } from "react-data-grid";
import { AppInlineError } from "@/components/app-error-view";
import type {
  RenderOpenReferencedTableLink,
  TableForeignKeyReference,
} from "@/components/data-grid/table-data-grid/foreign-key-reference-state";
import { buildPageLabel } from "@/components/data-grid/table-data-grid/grid-helpers";
import { ResultDataGrid } from "@/components/data-grid/table-data-grid/result-data-grid";
import {
  useSelectedTableColumns,
  useTableColumnLayout,
} from "@/components/data-grid/table-data-grid/use-table-column-layout";
import { Button } from "@/components/querylane-ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatLastFetchedLabel } from "@/features/data-explorer/last-fetched-label";
import {
  serializeTableFilterSearch,
  type TableFilterLogic,
  type TableFilterRule,
} from "@/features/data-explorer/table-data/filter-state";
import {
  type FetchFullCell,
  READ_CELL_MAX_BYTES,
} from "@/features/data-explorer/table-data/full-cell-resolver";
import { buildGridStatusItems } from "@/features/data-explorer/table-data/grid-status";
import {
  parseSortSearch,
  serializeSortSearch,
  useTableDataQuery,
} from "@/features/data-explorer/table-data/table-data-query";
import { isInvalidPageTokenError } from "@/features/data-explorer/table-data/use-table-data-controller";
import {
  type RefreshIntervalMs,
  useRefreshSettingsStore,
} from "@/features/user-settings/refresh-settings";
import { useReadCellValueMutation } from "@/hooks/api/table-data";
import { observeTask } from "@/lib/background-task";
import { parseRelationQualifiedName } from "@/lib/console-resources";
import { useListLayout } from "@/lib/list-columns";
import { normalizeAppUiError } from "@/lib/ui-error";
import {
  ReadCellValueRequestSchema,
  type ReadRowsResponse,
  type TableCell,
  type TableResultColumn,
  TableResultColumnSchema,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import type { Column as TableColumn } from "@/protogen/querylane/console/v1alpha1/table_pb";

interface TableDataGridProps {
  allowSqlExport?: boolean | undefined;
  children?: (state: {
    grid: ReactNode;
    lastFetchedLabel: string;
  }) => ReactNode;
  foreignKeyReferences?: readonly TableForeignKeyReference[] | undefined;
  initialPageSize?: number | undefined;
  name: string;
  renderOpenReferencedTableLink?: RenderOpenReferencedTableLink | undefined;
}

const DEFAULT_PAGE_SIZE = 50;
// Stable empties keep row/column derivations referentially equal across
// renders while data is undefined, so the React Compiler can memoize
// everything downstream of them.
const EMPTY_RESULT_COLUMNS: TableResultColumn[] = [];
const EMPTY_RESULT_ROWS: {
  rowKey: string;
  values: TableCell[];
}[] = [];

function reportAutoRefreshError(error: unknown) {
  toast.error("Auto refresh failed", {
    description:
      error instanceof Error
        ? error.message
        : "Refresh the table manually to try again.",
  });
}

function useAutoRefresh({
  dataUpdatedAt,
  intervalMs,
  isFetching,
  onRefresh,
}: {
  dataUpdatedAt: number;
  intervalMs: RefreshIntervalMs;
  isFetching: boolean;
  onRefresh: () => Promise<unknown> | undefined;
}) {
  const [manualRefreshAt, setManualRefreshAt] = useState(0);
  const refreshRef = useRef(onRefresh);
  const timerEpochMs = Math.max(dataUpdatedAt, manualRefreshAt);

  useEffect(function keepRefreshHandlerCurrent() {
    refreshRef.current = onRefresh;
  });

  useEffect(
    function scheduleAutoRefresh(): (() => void) | undefined {
      if (intervalMs === null || isFetching) {
        return undefined;
      }
      const startAt = timerEpochMs > 0 ? timerEpochMs : Date.now();
      const remaining = Math.max(0, startAt + intervalMs - Date.now());
      const timeoutId = globalThis.window.setTimeout(() => {
        setManualRefreshAt(Date.now());
        observeTask(
          Promise.resolve(refreshRef.current()),
          reportAutoRefreshError
        );
      }, remaining);
      return () => {
        globalThis.window.clearTimeout(timeoutId);
      };
    },
    [intervalMs, isFetching, timerEpochMs]
  );

  function refreshNow() {
    setManualRefreshAt(Date.now());
    return refreshRef.current();
  }

  return {
    refreshNow,
  };
}

function useDataGridRefreshState({
  dataUpdatedAt,
  isFetching,
  refetch,
}: {
  dataUpdatedAt: number;
  isFetching: boolean;
  refetch: () => Promise<unknown> | undefined;
}) {
  const refreshIntervalMs = useRefreshSettingsStore(
    (state) => state.refreshIntervalMs
  );
  const autoRefresh = useAutoRefresh({
    dataUpdatedAt,
    intervalMs: refreshIntervalMs,
    isFetching,
    onRefresh: refetch,
  });
  return {
    lastFetchedLabel: formatLastFetchedLabel(dataUpdatedAt),
    refreshNow: autoRefresh.refreshNow,
  };
}

/**
 * Selections are page-scoped: prior keys don't map across page, page size,
 * filter or sort changes, so the grid resets them when this key changes.
 */
function navigationStateKey({
  currentPageIndex,
  filterLogic,
  filterRules,
  name,
  pageSize,
  sortColumns,
}: {
  currentPageIndex: number;
  filterLogic: TableFilterLogic;
  filterRules: TableFilterRule[];
  name: string;
  pageSize: number;
  sortColumns: SortColumn[];
}): string {
  return `${name}:${currentPageIndex}:${pageSize}:${
    serializeTableFilterSearch({ logic: filterLogic, rules: filterRules }) ?? ""
  }:${serializeSortSearch(sortColumns) ?? ""}`;
}

/** Truncated previews resolve through ReadCellValue on this table. */
function useReadCellValueFetcher(name: string): FetchFullCell {
  const readCellValue = useReadCellValueMutation();
  return async (fullValueToken) => {
    const awaitedResult1 = await readCellValue.mutateAsync(
      create(ReadCellValueRequestSchema, {
        fullValueToken,
        maxBytes: READ_CELL_MAX_BYTES,
        name,
      })
    );
    return awaitedResult1.value;
  };
}

function buildTableDataQueryError(
  queryError: Error,
  isStalePageTokenError: boolean
) {
  const normalized = normalizeAppUiError(queryError, {
    action: "read_rows",
    area: "data-explorer.table-data-grid.rows",
    endpoint: "ReadRows",
    source: "query",
    surface: "inline",
  });
  if (!isStalePageTokenError) {
    return normalized;
  }
  return {
    ...normalized,
    detail: undefined,
    summary:
      "This page cursor is no longer valid — the table may have been rewritten or the cursor expired.",
    title: "Page cursor expired",
  };
}

function TableDataGridAlerts({
  hasStaleRows,
  invalidFilterRules,
  isStalePageTokenError,
  onClearFilters,
  onRetry,
  queryError,
}: {
  hasStaleRows: boolean;
  invalidFilterRules: {
    id: string;
    message: string;
  }[];
  isStalePageTokenError: boolean;
  onClearFilters: () => void;
  onRetry: () => Promise<unknown> | undefined;
  queryError: Error | null;
}) {
  if (queryError) {
    return (
      <div className="space-y-2">
        <AppInlineError
          error={buildTableDataQueryError(queryError, isStalePageTokenError)}
          onRetry={onRetry}
          retryLabel={isStalePageTokenError ? "Reload from page 1" : "Retry"}
        />
        {hasStaleRows ? (
          <p className="text-xs text-muted-foreground" role="status">
            {isStalePageTokenError
              ? "Showing the last loaded rows until you reload from page 1."
              : "Showing the last loaded rows until retry succeeds."}
          </p>
        ) : null}
      </div>
    );
  }
  if (invalidFilterRules.length > 0) {
    return (
      <Alert variant="destructive">
        <AlertTitle aria-level={2} role="heading">
          Filter not applied
        </AlertTitle>
        <AlertDescription>
          <ul className="list-disc space-y-1 pl-4">
            {invalidFilterRules.map((rule) => (
              <li key={rule.id}>{rule.message}</li>
            ))}
          </ul>
          <Button
            className="mt-2"
            onClick={onClearFilters}
            size="sm"
            type="button"
            variant="outline"
          >
            Clear filters
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  return null;
}

function buildAvailableColumns(
  columnCatalog: readonly TableColumn[],
  resultColumns: TableResultColumn[]
): TableResultColumn[] {
  if (columnCatalog.length === 0) {
    return resultColumns;
  }
  return columnCatalog.map((column) =>
    create(TableResultColumnSchema, {
      columnName: column.columnName,
      dataType: column.dataType,
      isNullable: column.isNullable,
      rawType: column.rawType,
    })
  );
}

function hasColumnMetadata(
  availableColumns: readonly TableResultColumn[],
  resultSet: unknown
): boolean {
  return availableColumns.length > 0 || resultSet !== undefined;
}

function availableNextPageToken({
  error,
  isFetching,
  response,
}: {
  error: unknown;
  isFetching: boolean;
  response: ReadRowsResponse | undefined;
}): string {
  if (Boolean(error) || isFetching) {
    return "";
  }
  return response?.nextPageToken ?? "";
}

function resolveReadRowsVisibility({
  current,
  error,
  lastSuccessful,
}: {
  current: ReadRowsResponse | undefined;
  error: unknown;
  lastSuccessful: ReadRowsResponse | undefined;
}) {
  const data = current ?? (Boolean(error) ? lastSuccessful : undefined);
  return {
    data,
    hasStaleRows: Boolean(Boolean(error) && data),
    isPreviousRequestFallback: Boolean(Boolean(error) && !current && data),
  };
}

function shouldSuppressStatusAndPagination({
  error,
  isPreviousRequestFallback,
  rowCount,
}: {
  error: unknown;
  isPreviousRequestFallback: boolean;
  rowCount: number;
}): boolean {
  return isPreviousRequestFallback || (Boolean(error) && rowCount === 0);
}

function buildTableDataPageLabel({
  currentPageIndex,
  pageSize,
  rowCount,
  rowsReturned,
}: {
  currentPageIndex: number;
  pageSize: number;
  rowCount: Parameters<typeof buildPageLabel>[0]["rowCount"];
  rowsReturned: number;
}): string {
  if (rowsReturned === 0) {
    return currentPageIndex === 0
      ? "Page 1 of 1"
      : `Page ${currentPageIndex + 1}`;
  }
  return buildPageLabel({
    pageIndex: currentPageIndex,
    pageSize,
    rowCount,
  });
}
function TableDataGrid({
  allowSqlExport = true,
  children,
  foreignKeyReferences,
  name,
  initialPageSize = DEFAULT_PAGE_SIZE,
  renderOpenReferencedTableLink,
}: TableDataGridProps) {
  const relationQualifiedName = parseRelationQualifiedName(name);
  const [filterSearch, setFilterSearch] = useState<string>();
  const sharedLayout = useListLayout(`table-data:${name}`);
  const sortSearch = serializeSortSearch(
    (sharedLayout.sorting ?? []).map((sort) => ({
      columnKey: sort.id,
      direction: sort.desc ? "DESC" : "ASC",
    }))
  );
  function setSortSearch(next: string | undefined) {
    const sorting = parseSortSearch(next).map((sort) => ({
      id: sort.columnKey,
      desc: sort.direction === "DESC",
    }));
    sharedLayout.setSorting(sorting.length > 0 ? sorting : undefined);
  }
  const [pageSize, setPageSize] = useState(initialPageSize);
  const selectedColumns = useSelectedTableColumns(name);
  const {
    columnCatalog,
    controller,
    error: queryStateError,
    filterLogic,
    filterRules,
    invalidFilterRules,
    isLoading: isQueryStateValidationLoading,
    refetch,
    rowsQuery,
  } = useTableDataQuery({
    filterSearch,
    name,
    onFilterSearchChange: setFilterSearch,
    onPageSizeChange: setPageSize,
    onSortSearchChange: setSortSearch,
    pageSize,
    selectedColumns,
    sortSearch,
  });
  const {
    data,
    dataUpdatedAt,
    error,
    isFetching,
    isLoading,
    isPlaceholderData,
    lastSuccessfulData,
  } = rowsQuery;
  // Use TanStack Query's successful data, including the most recent page for
  // the same request shape. Filters, sorts, projections, and tables keep
  // separate identities so a failure never displays unrelated rows.
  const queryError = queryStateError ?? error;
  const {
    data: visibleData,
    hasStaleRows,
    isPreviousRequestFallback,
  } = resolveReadRowsVisibility({
    current: data,
    error: queryError,
    lastSuccessful: lastSuccessfulData,
  });
  const refreshState = useDataGridRefreshState({
    dataUpdatedAt,
    isFetching,
    refetch,
  });
  const fetchFullCell = useReadCellValueFetcher(name);
  const gridLoading = isLoading || isQueryStateValidationLoading;
  // A page/sort/filter change starts a new request while `placeholderData`
  // keeps the prior rows on screen (isPlaceholderData). Dim those rows and
  // float a refreshing pill so slow loads read as "loading" without losing
  // continuity. Gated on isPlaceholderData rather than raw isFetching so a
  // same-key refetch — the toolbar Refresh button or a reconnect — doesn't
  // grey out and disable unchanged rows (the toolbar spinner covers those).
  const isRefetchingRows = isPlaceholderData && !gridLoading;

  const resultSet = visibleData?.resultSet ?? {
    columns: EMPTY_RESULT_COLUMNS,
    rows: EMPTY_RESULT_ROWS,
    rowCount: undefined,
    rowIdentity: undefined,
  };
  const {
    columns: resultColumns,
    rows: resultRows,
    rowCount,
    rowIdentity,
  } = resultSet;

  const availableColumns = buildAvailableColumns(columnCatalog, resultColumns);
  const columnLayout = useTableColumnLayout({
    availableColumns,
    columns: resultColumns,
    hasColumnMetadata: hasColumnMetadata(
      availableColumns,
      visibleData?.resultSet
    ),
    tableName: name,
  });

  const pageLabel = buildTableDataPageLabel({
    currentPageIndex: controller.currentPageIndex,
    pageSize: controller.pageSize,
    rowCount,
    rowsReturned: resultRows.length,
  });
  const nextPageToken = availableNextPageToken({
    error: queryError,
    isFetching,
    response: visibleData,
  });
  const hasNext = nextPageToken !== "";
  const isStalePageTokenError =
    controller.currentPageIndex > 0 && isInvalidPageTokenError(queryError);
  const statusItems = visibleData?.resultSet
    ? buildGridStatusItems({
        hasNext,
        limits: visibleData.limits,
        pageSize: controller.pageSize,
        rowsReturned: resultRows.length,
      })
    : [];

  const handleFilterChange = (
    next: TableFilterRule[],
    nextLogic: TableFilterLogic = filterLogic
  ) => {
    setFilterSearch(
      serializeTableFilterSearch({ logic: nextLogic, rules: next })
    );
  };
  const clearFilters = () => {
    setFilterSearch(undefined);
  };
  const handleRefresh = (): Promise<unknown> | undefined => {
    if (isStalePageTokenError) {
      controller.resetPagination();
      return undefined;
    }
    return refreshState.refreshNow();
  };
  const handleSortChange = (next: SortColumn[]) => {
    controller.setSortColumns(next);
  };

  const grid = (
    <ResultDataGrid
      alerts={
        <TableDataGridAlerts
          hasStaleRows={hasStaleRows}
          invalidFilterRules={invalidFilterRules}
          isStalePageTokenError={isStalePageTokenError}
          onClearFilters={clearFilters}
          onRetry={handleRefresh}
          queryError={queryError}
        />
      }
      allowSqlExport={allowSqlExport}
      availableColumns={availableColumns}
      columnLayout={columnLayout}
      fetchFullCell={fetchFullCell}
      filters={{
        logic: filterLogic,
        onChange: handleFilterChange,
        rules: filterRules,
        title: `Filter ${relationQualifiedName.schema}.${relationQualifiedName.relation}`,
      }}
      foreignKeyReferences={foreignKeyReferences}
      isLoading={gridLoading}
      isRefetchingRows={isRefetchingRows}
      onSortChange={handleSortChange}
      pagination={{
        currentPageIndex: controller.currentPageIndex,
        hasNext,
        onNext: () => {
          if (nextPageToken) {
            controller.goNext(nextPageToken);
          }
        },
        onPageSizeChange: controller.setPageSize,
        onPrev: controller.goPrev,
        pageLabel,
        pageSize: controller.pageSize,
      }}
      queryErrorActive={Boolean(queryError)}
      refresh={{
        isFetching,
        lastFetchedLabel: refreshState.lastFetchedLabel,
        onRefresh: handleRefresh,
      }}
      renderOpenReferencedTableLink={renderOpenReferencedTableLink}
      resetKey={navigationStateKey({
        currentPageIndex: controller.currentPageIndex,
        filterLogic,
        filterRules,
        name,
        pageSize: controller.pageSize,
        sortColumns: controller.sortColumns,
      })}
      resourceName={name}
      resultColumns={resultColumns}
      resultRows={resultRows}
      rowIdentity={rowIdentity}
      sortColumns={controller.sortColumns}
      statusItems={statusItems}
      suppressStatusAndPagination={shouldSuppressStatusAndPagination({
        error: queryError,
        isPreviousRequestFallback,
        rowCount: resultRows.length,
      })}
    />
  );

  if (children) {
    return (
      <>
        {children({
          grid,
          lastFetchedLabel: refreshState.lastFetchedLabel,
        })}
      </>
    );
  }

  return grid;
}

export { TableDataGrid };
