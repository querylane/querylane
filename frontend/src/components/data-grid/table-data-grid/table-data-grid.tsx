"use client";

import { create } from "@bufbuild/protobuf";
import type { ReactNode } from "react";
import { Suspense, useState } from "react";
import type { SortColumn } from "react-data-grid";
import type {
  RenderOpenReferencedTableLink,
  TableForeignKeyReference,
} from "@/components/data-grid/table-data-grid/cell/reference-state";
import {
  useSelectedTableColumns,
  useTableColumnLayout,
} from "@/components/data-grid/table-data-grid/columns/use-table-column-layout";
import { buildPageLabel } from "@/components/data-grid/table-data-grid/grid-helpers";
import { LazyResultDataGrid } from "@/components/data-grid/table-data-grid/table/lazy-result";
import { TabSkeleton } from "@/features/data-explorer/explorer-table-detail/shared-ui";
import type { TableFilterRule } from "@/features/data-explorer/table-data/filters/filter-state";
import type { TableFilterLogic } from "@/features/data-explorer/table-data/filters/logic";
import { serializeTableFilterSearch } from "@/features/data-explorer/table-data/filters/search";
import { buildGridStatusItems } from "@/features/data-explorer/table-data/grid-status";
import {
  parseSortSearch,
  serializeSortSearch,
  useTableDataQuery,
} from "@/features/data-explorer/table-data/table-data-query";
import { useListLayout } from "@/lib/lists/columns";
import { parseRelationQualifiedName } from "@/lib/resources/parse";
import type {
  ReadRowsResponse,
  TableCell,
  TableResultColumn,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { TableResultColumnSchema } from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import type { Column as TableColumn } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { TableDataGridAlerts } from "./table/alerts";
import {
  navigationStateKey,
  useDataGridRefreshState,
  useReadCellValueFetcher,
} from "./table/live-rows";

interface TableDataGridProps {
  active: boolean;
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

const EMPTY_RESULT_COLUMNS: TableResultColumn[] = [];

const EMPTY_RESULT_ROWS: {
  rowKey: string;
  values: TableCell[];
}[] = [];

const buildAvailableColumns = (
  columnCatalog: readonly TableColumn[],
  resultColumns: TableResultColumn[]
) => {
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
};

const hasColumnMetadata = (
  availableColumns: readonly TableResultColumn[],
  resultSet: unknown
) => availableColumns.length > 0 || resultSet !== undefined;

const availableNextPageToken = ({
  error,
  isFetching,
  response,
}: {
  error: unknown;
  isFetching: boolean;
  response: ReadRowsResponse | undefined;
}) => {
  const readFailed = Boolean(error);

  if (readFailed || isFetching) {
    return "";
  }

  return response?.nextPageToken ?? "";
};

const resolveReadRowsVisibility = ({
  current,
  error,
  getLastSuccessfulPage,
}: {
  current: ReadRowsResponse | undefined;
  error: unknown;
  getLastSuccessfulPage: () => ReadRowsResponse | undefined;
}) => {
  const readFailed = Boolean(error);
  const data = current ?? (readFailed ? getLastSuccessfulPage() : undefined);

  return {
    data,
    hasStaleRows: readFailed && data !== undefined,
    isPreviousRequestFallback:
      readFailed && current === undefined && data !== undefined,
  };
};

const shouldSuppressStatusAndPagination = ({
  error,
  isPreviousRequestFallback,
  rowCount,
}: {
  error: unknown;
  isPreviousRequestFallback: boolean;
  rowCount: number;
}) => isPreviousRequestFallback || (Boolean(error) && rowCount === 0);

const TableDataGrid = ({
  active,
  allowSqlExport = true,
  children,
  foreignKeyReferences,
  name,
  initialPageSize = DEFAULT_PAGE_SIZE,
  renderOpenReferencedTableLink,
}: TableDataGridProps) => {
  const relationQualifiedName = parseRelationQualifiedName(name);
  const [filterSearch, setFilterSearch] = useState<string>();
  const sharedLayout = useListLayout(`table-data:${name}`);

  const sortSearch = serializeSortSearch(
    (sharedLayout.sorting ?? []).map((sort) => ({
      columnKey: sort.id,
      direction: sort.desc ? "DESC" : "ASC",
    }))
  );

  const setSortSearch = (next: string | undefined) => {
    const sorting = parseSortSearch(next).map((sort) => ({
      id: sort.columnKey,
      desc: sort.direction === "DESC",
    }));

    sharedLayout.setSorting(sorting.length > 0 ? sorting : undefined);
  };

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
    active,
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
    getLastSuccessfulPage,
  } = rowsQuery;

  const queryError = queryStateError ?? error;

  const {
    data: visibleData,
    hasStaleRows,
    isPreviousRequestFallback,
  } = resolveReadRowsVisibility({
    current: data,
    error: queryError,
    getLastSuccessfulPage,
  });

  const refreshState = useDataGridRefreshState({
    dataUpdatedAt,
    enabled: rowsQuery.isEnabled,
    isFetching,
    refetch,
  });

  const fetchFullCell = useReadCellValueFetcher(name);
  const gridLoading = isLoading || isQueryStateValidationLoading;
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

  const pageLabel =
    resultRows.length === 0
      ? "Page 1 of 1"
      : buildPageLabel({
          pageIndex: controller.currentPageIndex,
          pageSize: controller.pageSize,
          rowCount,
        });

  const nextPageToken = availableNextPageToken({
    error: queryError,
    isFetching,
    response: visibleData,
  });

  const hasNext = nextPageToken !== "";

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

  const handleRefresh = refreshState.refreshNow;

  const handleSortChange = (next: SortColumn[]) => {
    controller.setSortColumns(next);
  };

  const grid = (
    <Suspense fallback={<TabSkeleton />}>
      <LazyResultDataGrid
        alerts={
          <TableDataGridAlerts
            hasStaleRows={hasStaleRows}
            invalidFilterRules={invalidFilterRules}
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
    </Suspense>
  );

  if (children) {
    return (
      <>
        {children({
          grid,
          lastFetchedLabel: active ? refreshState.lastFetchedLabel : "",
        })}
      </>
    );
  }

  return grid;
};

export { TableDataGrid };
