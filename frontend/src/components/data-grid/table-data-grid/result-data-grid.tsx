"use client";

import type { ReactNode } from "react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useMountResource } from "@/hooks/use-mount-resource";
import type { ResultDataGridChromeProps } from "./chrome/result-chrome";
import { ResultDataGridContent } from "./chrome/result-content";
import "react-data-grid/lib/styles.css";
import type { Column, SortColumn } from "react-data-grid";
import { setGridCell } from "@/components/data-grid/table-data-grid/cell/access";
import type { ContextMenuState } from "@/components/data-grid/table-data-grid/cell/interaction-handlers";
import { buildCellInteractionHandlers } from "@/components/data-grid/table-data-grid/cell/interaction-handlers";
import type {
  RenderOpenReferencedTableLink,
  TableForeignKeyReference,
} from "@/components/data-grid/table-data-grid/cell/reference-state";
import { isGridActionColumnKey } from "@/components/data-grid/table-data-grid/columns/action-columns";
import { useGridColumns } from "@/components/data-grid/table-data-grid/columns/use-grid-columns";
import type { TableColumnLayoutController } from "@/components/data-grid/table-data-grid/columns/use-table-column-layout";
import { staticColumnLayout } from "@/components/data-grid/table-data-grid/columns/use-table-column-layout";
import type { GridRow } from "@/components/data-grid/table-data-grid/grid-row-model";
import {
  fallbackRowKey,
  ROW_KEY_FIELD,
} from "@/components/data-grid/table-data-grid/grid-row-model";
import type {
  GridEmptyMessage,
  ResultDataGridFilters,
  ResultDataGridPagination,
  ResultDataGridRefresh,
  ResultRow,
} from "@/components/data-grid/table-data-grid/result-data-grid-types";
import { getDisplayedDataColumnKeys } from "@/components/data-grid/table-data-grid/selection/blocks";
import { createCellSelectionStore } from "@/components/data-grid/table-data-grid/selection/store";
import { useSelectionActions } from "@/components/data-grid/table-data-grid/selection/use-actions";
import { DataValueDialogProvider } from "@/components/data-grid/table-data-grid/value/dialog-provider";
import type { FetchFullCell } from "@/features/data-explorer/table-data/full-cell-resolver";
import type { GridStatusItem } from "@/features/data-explorer/table-data/grid-status";
import type { TableResultColumn } from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import type { RowIdentity_Source } from "@/protogen/querylane/console/v1alpha1/table_pb";
import "@/components/data-grid/table-data-grid/data-grid-theme.css";

/**
 * The interactive result grid shared by the Data Explorer and the SQL
 * workbench: multi-cell selection (drag, shift, ctrl, keyboard, select all),
 * the cell context menu, selection copy/export, the value dialog, the record
 * drawer, column header menus and the column layout. It renders whatever
 * rows it is given; fetching, paging, filtering and refreshing belong to the
 * caller and arrive as optional capabilities.
 */

interface ResultDataGridProps {
  /** Rendered under the toolbar (query errors, invalid filters). */
  alerts?: ReactNode;
  /** Offers "Copy row as SQL INSERT" and SQL export; defaults to true. */
  allowSqlExport?: boolean | undefined;
  /** Accessible name of the grid; defaults to "Table data". */
  ariaLabel?: string | undefined;
  /** Column catalog for the column/sort pickers; defaults to the result columns. */
  availableColumns?: TableResultColumn[] | undefined;
  /** Column order/visibility; omit for grids that show results as returned. */
  columnLayout?: TableColumnLayoutController | undefined;
  /**
   * Column header menu (sort, hide, freeze) and drag-to-reorder; defaults to
   * true. Query results turn it off: their shape belongs to the SQL.
   */
  columnMenu?: boolean | undefined;
  /** Replaces the default empty-grid copy. */
  emptyMessage?: GridEmptyMessage | undefined;
  /** Resolves truncated cell previews (ReadCellValue); omit when never truncated. */
  fetchFullCell?: FetchFullCell | undefined;
  /** Grow with the parent panel instead of keeping the explorer's minimum height. */
  fill?: boolean | undefined;
  filters?: ResultDataGridFilters | undefined;
  foreignKeyReferences?: readonly TableForeignKeyReference[] | undefined;
  /** Initial load: shows the skeleton instead of the grid. */
  isLoading?: boolean | undefined;
  /** Rows on screen belong to the previous request: dim them. */
  isRefetchingRows?: boolean | undefined;
  /** Server sort; omit for results whose order the statement decides. */
  onSortChange?: ((next: SortColumn[]) => void) | undefined;
  pagination?: ResultDataGridPagination | undefined;
  /** Hides the empty state while an error explains the missing rows. */
  queryErrorActive?: boolean | undefined;
  /** Record drawer heading; defaults to the resource's schema.table. */
  recordTitle?: string | undefined;
  refresh?: ResultDataGridRefresh | undefined;
  renderOpenReferencedTableLink?: RenderOpenReferencedTableLink | undefined;
  /** Selections are scoped to one result: a new key clears them. */
  resetKey: string;
  /** Table resource name: export file names, INSERT target, record fields. */
  resourceName: string;
  resultColumns: TableResultColumn[];
  resultRows: readonly ResultRow[];
  rowIdentity?:
    | { columnNames: string[]; source: RowIdentity_Source }
    | null
    | undefined;
  /** Row checkboxes for copying/exporting whole rows; defaults to true. */
  rowSelection?: boolean | undefined;
  showRowNumbers?: boolean | undefined;
  sortColumns?: SortColumn[] | undefined;
  statusItems?: GridStatusItem[] | undefined;
  /** Drops the status bar and pagination (stale or failed requests). */
  suppressStatusAndPagination?: boolean | undefined;
  /** Filter/sort/columns/expand toolbar; defaults to true. */
  toolbar?: boolean | undefined;
}

const NO_FOREIGN_KEY_REFERENCES: readonly TableForeignKeyReference[] = [];

const NO_STATUS_ITEMS: GridStatusItem[] = [];

const NO_SORT_COLUMNS: SortColumn[] = [];

const useCellSelectionStore = () => {
  const store = useMountResource(createCellSelectionStore);

  return store;
};

const useOpenRowState = (rows: GridRow[]) => {
  const [openRowKey, setOpenRowKey] = useState<string | null>(null);

  const openRowIndex =
    openRowKey === null
      ? null
      : rows.findIndex((row) => row[ROW_KEY_FIELD] === openRowKey);

  const resolvedOpenRowIndex =
    openRowIndex !== null && openRowIndex >= 0 ? openRowIndex : null;

  const setOpenRowIndex = (next: number | null) => {
    setOpenRowKey(next === null ? null : (rows[next]?.[ROW_KEY_FIELD] ?? null));
  };

  return {
    openRowIndex: resolvedOpenRowIndex,
    setOpenRowIndex,
  };
};

const buildGridRows = (
  resultRows: readonly ResultRow[],
  resultColumns: TableResultColumn[]
) =>
  resultRows.map((row, rowIndex) => {
    const grouped: GridRow = {
      [ROW_KEY_FIELD]: row.rowKey || fallbackRowKey(rowIndex),
      cells: new Map(),
    };

    for (const [columnIndex, column] of resultColumns.entries()) {
      setGridCell(grouped, column, row.values[columnIndex]);
    }

    return grouped;
  });

const optionalHandler = (enabled: boolean, handler: () => void) =>
  enabled ? handler : undefined;

const useOnKeyChange = (key: string, onChange: () => void) => {
  const handleChange = useEffectEvent(onChange);
  const previousKeyRef = useRef(key);

  useEffect(() => {
    if (previousKeyRef.current === key) {
      return;
    }

    previousKeyRef.current = key;

    handleChange();
  }, [key]);
};

const dataColumnStartIndex = (columns: Column<GridRow>[]) =>
  columns.filter((column) => isGridActionColumnKey(column.key)).length;

const ResultDataGrid = ({
  alerts,
  allowSqlExport = true,
  ariaLabel,
  availableColumns,
  columnLayout: providedColumnLayout,
  columnMenu = true,
  emptyMessage,
  fetchFullCell,
  fill = false,
  filters,
  foreignKeyReferences = NO_FOREIGN_KEY_REFERENCES,
  isLoading = false,
  isRefetchingRows = false,
  onSortChange,
  pagination,
  queryErrorActive = false,
  recordTitle,
  refresh,
  renderOpenReferencedTableLink,
  resetKey,
  resourceName,
  resultColumns,
  resultRows,
  rowIdentity,
  rowSelection = true,
  showRowNumbers = false,
  sortColumns = NO_SORT_COLUMNS,
  statusItems = NO_STATUS_ITEMS,
  suppressStatusAndPagination = false,
  toolbar = true,
}: ResultDataGridProps) => {
  const columnLayout =
    providedColumnLayout ?? staticColumnLayout(resultColumns);

  const { setColumnVisibility } = columnLayout;
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [isDataGridExpanded, setIsDataGridExpanded] = useState(false);

  const [selectedRows, setSelectedRows] = useState<ReadonlySet<string>>(
    () => new Set()
  );

  const cellSelectionStore = useCellSelectionStore();
  const rows = buildGridRows(resultRows, resultColumns);
  const { openRowIndex, setOpenRowIndex } = useOpenRowState(rows);

  useOnKeyChange(resetKey, () => {
    cellSelectionStore.clear();

    if (selectedRows.size > 0) {
      setSelectedRows(new Set());
    }

    if (openRowIndex !== null) {
      setOpenRowIndex(null);
    }
  });

  const [frozenColumns, setFrozenColumns] = useState<ReadonlySet<string>>(
    () => new Set()
  );

  const handleSortChange = (next: SortColumn[]) => {
    onSortChange?.(next);
  };

  const { columns, pkColumnSet } = useGridColumns({
    displayColumns: columnLayout.displayColumns,
    foreignKeyReferences,
    frozenColumns,
    onFrozenColumnsChange: setFrozenColumns,
    onHideColumn:
      setColumnVisibility === undefined
        ? undefined
        : (columnKey) => {
            setColumnVisibility(columnKey, false);
          },
    renderOpenReferencedTableLink,
    resultColumns,
    rowIdentity,
    setOpenRowIndex,
    setSortColumns: handleSortChange,
    columnMenu,
    rowSelection,
    showRowNumbers,
    sortColumns,
  });

  const dataColumnStart = dataColumnStartIndex(columns);
  const displayedDataColumnKeys = getDisplayedDataColumnKeys(columns);

  useOnKeyChange(
    JSON.stringify([
      displayedDataColumnKeys,
      rows.map((row) => row[ROW_KEY_FIELD]),
    ]),
    () => {
      cellSelectionStore.clear();
    }
  );

  const selectionActions = useSelectionActions({
    cellSelectionStore,
    columns,
    dataColumnStart,
    fetchFullCell,
    resourceName,
    resultColumns,
    rows,
    selectedRows,
    setSelectedRows,
  });

  const cellHandlers = buildCellInteractionHandlers({
    cellSelectionStore,
    contextMenu,
    dataColumnCount: displayedDataColumnKeys.length,
    dataColumnStart,
    rowCount: rows.length,
    selectionActions,
    setContextMenu,
  });

  const chromeProps: ResultDataGridChromeProps = {
    alerts,
    showToolbar: toolbar,
    allowSqlExport,
    ariaLabel,
    availableColumns: availableColumns ?? resultColumns,
    cellSelectionStore,
    columnLayout,
    columns,
    emptyMessage,
    fill,
    filters,
    isLoading,
    isRefetchingRows,
    onCellContextMenu: cellHandlers.handleCellContextMenu,
    onCellCopy: selectionActions.handleCellCopy,
    onCellKeyDown: cellHandlers.handleCellKeyDown,
    onCellMouseDown: cellHandlers.handleCellMouseDown,
    onClearSelection: selectionActions.clearSelection,
    onCopySelection: selectionActions.handleCopySelection,
    onExportSelection: selectionActions.handleExportSelection,
    onSelectedRowsChange: setSelectedRows,
    onSortChange: handleSortChange,
    onToggleExpanded: () => {
      setIsDataGridExpanded(true);
    },
    pagination,
    queryErrorActive,
    refresh,
    rows,
    selectedRows,
    sortColumns,
    statusItems,
    suppressStatusAndPagination,
    variant: "default",
  };

  const closeContextMenu = () => {
    setContextMenu(null);
  };

  return (
    <DataValueDialogProvider>
      <ResultDataGridContent
        chromeProps={chromeProps}
        contextMenu={contextMenu}
        fill={fill}
        isDataGridExpanded={isDataGridExpanded}
        name={resourceName}
        onCloseContextMenu={closeContextMenu}
        onContextMenuCopyCell={cellHandlers.handleContextMenuCopyCell}
        onContextMenuCopyRow={cellHandlers.handleContextMenuCopyRow}
        onContextMenuCopyRowAsSql={optionalHandler(
          allowSqlExport,
          cellHandlers.handleContextMenuCopyRowAsSql
        )}
        onDataGridExpandedChange={setIsDataGridExpanded}
        openRowIndex={openRowIndex}
        pkColumnSet={pkColumnSet}
        recordTitle={recordTitle}
        resultColumns={resultColumns}
        rows={rows}
        setOpenRowIndex={setOpenRowIndex}
      />
    </DataValueDialogProvider>
  );
};

export { ResultDataGrid };
