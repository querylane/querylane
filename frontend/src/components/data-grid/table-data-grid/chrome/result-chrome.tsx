"use client";

import { cn } from "cn";
import type { ClipboardEvent, ReactNode } from "react";
import type {
  CellCopyArgs,
  CellKeyboardEvent,
  CellKeyDownArgs,
  CellMouseArgs,
  CellMouseEvent,
  Column,
  SortColumn,
} from "react-data-grid";
import type { TableColumnLayoutController } from "@/components/data-grid/table-data-grid/columns/use-table-column-layout";
import { DataGridToolbar } from "@/components/data-grid/table-data-grid/data-grid-toolbar";
import { GridBody } from "@/components/data-grid/table-data-grid/grid-rendering";
import type { GridRow } from "@/components/data-grid/table-data-grid/grid-row-model";
import { GridStatusBar } from "@/components/data-grid/table-data-grid/grid-status-bar";
import { GridSurface } from "@/components/data-grid/table-data-grid/grid-surface";
import type {
  GridEmptyMessage,
  ResultDataGridFilters,
  ResultDataGridPagination,
  ResultDataGridRefresh,
} from "@/components/data-grid/table-data-grid/result-data-grid-types";
import type { CellSelectionStore } from "@/components/data-grid/table-data-grid/selection/store";
import { PaginationFooter } from "@/components/ui/querylane/tables/pagination-footer";
import type { ExportFormat } from "@/features/data-explorer/table-data/export/file-details";
import type { GridStatusItem } from "@/features/data-explorer/table-data/grid-status";
import { HIGH_VOLUME_PAGE_SIZE_OPTIONS } from "@/lib/pagination";
import type { TableResultColumn } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const ResultDataGridPager = ({
  isFlush,
  pagination: {
    currentPageIndex,
    hasNext,
    onNext,
    onPageSizeChange,
    onPrev,
    pageLabel,
    pageSize,
  },
}: {
  isFlush: boolean;
  pagination: ResultDataGridPagination;
}) => (
  <PaginationFooter
    hasNext={hasNext}
    hasPrev={currentPageIndex > 0}
    onNext={onNext}
    onPageSizeChange={onPageSizeChange}
    onPrev={onPrev}
    pageLabel={pageLabel}
    pageSize={pageSize}
    pageSizeOptions={HIGH_VOLUME_PAGE_SIZE_OPTIONS}
    presentation={isFlush ? "inset" : undefined}
  />
);

const ResultDataGridFooter = ({
  isFlush,
  pagination,
  statusItems,
}: {
  isFlush: boolean;
  pagination?: ResultDataGridPagination | undefined;
  statusItems: GridStatusItem[];
}) => (
  <>
    {statusItems.length > 0 || pagination ? (
      <GridStatusBar
        className={isFlush ? "border-t-0 px-3 pt-1.5 sm:px-4" : undefined}
        items={statusItems}
      />
    ) : null}
    {pagination ? (
      <ResultDataGridPager isFlush={isFlush} pagination={pagination} />
    ) : null}
  </>
);

const ResultDataGridHeader = ({
  alerts,
  isFlush,
  toolbar,
}: {
  alerts?: ReactNode;
  isFlush: boolean;
  toolbar: ReactNode;
}) => {
  if (!(Boolean(toolbar) || Boolean(alerts))) {
    return null;
  }

  return (
    <div
      className={cn(
        "flex shrink-0 flex-col gap-2",
        isFlush && "px-3 py-2 sm:px-4"
      )}
    >
      {toolbar}
      {alerts}
    </div>
  );
};

const ResultDataGridChrome = ({
  alerts,
  showToolbar,
  allowSqlExport,
  ariaLabel,
  availableColumns,
  cellSelectionStore,
  columnLayout,
  columns,
  emptyMessage,
  fill,
  filters,
  isLoading,
  isRefetchingRows,
  onCellContextMenu,
  onCellCopy,
  onCellKeyDown,
  onCellMouseDown,
  onClearSelection,
  onCopySelection,
  onExportSelection,
  onSelectedRowsChange,
  onSortChange,
  onToggleExpanded,
  pagination,
  queryErrorActive,
  refresh,
  rows,
  selectedRows,
  sortColumns,
  statusItems,
  suppressStatusAndPagination,
  variant,
}: ResultDataGridChromeProps) => {
  const isFlush = variant !== "expanded";

  const { setFetchVisibleColumns: handleFetchVisibleColumnsChange } =
    columnLayout;

  const handleColumnsReorder = (
    sourceColumnKey: string,
    targetColumnKey: string
  ) => {
    columnLayout.reorderColumns?.(sourceColumnKey, targetColumnKey);
  };

  const handleColumnLayoutReset = () => {
    columnLayout.reset?.();
  };

  const handleColumnOrderChange = (order: string[]) => {
    columnLayout.setColumnOrder?.(order);
  };

  const handleColumnVisibilityChange = (
    columnKey: string,
    visible: boolean
  ) => {
    columnLayout.setColumnVisibility?.(columnKey, visible);
  };

  return (
    <>
      <ResultDataGridHeader
        alerts={alerts}
        isFlush={isFlush}
        toolbar={
          showToolbar ? (
            <DataGridToolbar
              allowSqlExport={allowSqlExport}
              className={variant === "expanded" ? "pr-12" : undefined}
              columnOrder={columnLayout.columnOrder}
              columns={availableColumns}
              fetchVisibleColumns={columnLayout.fetchVisibleColumns}
              filterLogic={filters?.logic}
              filterRules={filters?.rules}
              filterTitle={filters?.title}
              hiddenColumnKeys={columnLayout.hiddenColumnKeys}
              isColumnLayoutCustomized={columnLayout.isCustomized}
              isExpanded={variant === "expanded"}
              isFetching={refresh?.isFetching ?? false}
              lastFetchedLabel={refresh?.lastFetchedLabel}
              onClearSelection={onClearSelection}
              onColumnLayoutReset={handleColumnLayoutReset}
              onColumnOrderChange={handleColumnOrderChange}
              onColumnVisibilityChange={handleColumnVisibilityChange}
              onCopySelection={onCopySelection}
              onExportSelection={onExportSelection}
              onFetchVisibleColumnsChange={handleFetchVisibleColumnsChange}
              onFilterChange={filters?.onChange}
              onRefresh={refresh?.onRefresh}
              onSortChange={onSortChange}
              onToggleExpanded={onToggleExpanded}
              selectedCount={selectedRows.size}
              sortColumns={sortColumns}
            />
          ) : null
        }
      />

      <GridSurface
        busy={isRefetchingRows}
        fill={fill}
        loading={isLoading || isRefetchingRows}
        refreshStatusLabel={refresh?.lastFetchedLabel}
        variant={variant}
      >
        <GridBody
          ariaLabel={ariaLabel}
          cellSelectionStore={cellSelectionStore}
          columns={columns}
          emptyMessage={emptyMessage}
          flush={isFlush}
          hasActiveFilter={(filters?.rules.length ?? 0) > 0}
          isLoading={isLoading}
          onCellContextMenu={onCellContextMenu}
          onCellCopy={onCellCopy}
          onCellKeyDown={onCellKeyDown}
          onCellMouseDown={onCellMouseDown}
          onColumnsReorder={handleColumnsReorder}
          onSelectedRowsChange={onSelectedRowsChange}
          onSortChange={onSortChange}
          rows={rows}
          selectedRows={selectedRows}
          sortColumns={sortColumns}
          suppressEmptyState={queryErrorActive}
        />
      </GridSurface>

      {suppressStatusAndPagination ? null : (
        <ResultDataGridFooter
          isFlush={isFlush}
          pagination={pagination}
          statusItems={statusItems}
        />
      )}
    </>
  );
};

export interface ResultDataGridChromeProps {
  alerts?: ReactNode;
  allowSqlExport: boolean;
  ariaLabel?: string | undefined;
  availableColumns: TableResultColumn[];
  cellSelectionStore: CellSelectionStore;
  columnLayout: TableColumnLayoutController;
  columns: Column<GridRow>[];
  emptyMessage?: GridEmptyMessage | undefined;
  fill: boolean;
  filters?: ResultDataGridFilters | undefined;
  isLoading: boolean;
  isRefetchingRows: boolean;
  onCellContextMenu: (
    args: CellMouseArgs<GridRow>,
    event: CellMouseEvent
  ) => void;
  onCellCopy: (
    args: CellCopyArgs<GridRow>,
    event: ClipboardEvent<HTMLDivElement>
  ) => void;
  onCellKeyDown: (
    args: CellKeyDownArgs<GridRow>,
    event: CellKeyboardEvent
  ) => void;
  onCellMouseDown: (
    args: CellMouseArgs<GridRow>,
    event: CellMouseEvent
  ) => void;
  onClearSelection: () => void;
  onCopySelection: (format: ExportFormat) => void;
  onExportSelection: (format: ExportFormat) => void;
  onSelectedRowsChange: (next: ReadonlySet<string>) => void;
  onSortChange: (next: SortColumn[]) => void;
  onToggleExpanded: () => void;
  pagination?: ResultDataGridPagination | undefined;
  queryErrorActive: boolean;
  refresh?: ResultDataGridRefresh | undefined;
  rows: GridRow[];
  selectedRows: ReadonlySet<string>;
  showToolbar: boolean;
  sortColumns: SortColumn[];
  statusItems: GridStatusItem[];
  suppressStatusAndPagination: boolean;
  variant: "default" | "expanded";
}

export { ResultDataGridChrome };
