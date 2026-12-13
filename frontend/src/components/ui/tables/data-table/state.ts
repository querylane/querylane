import {
  functionalUpdate,
  type RowData,
  useTable,
} from "@tanstack/react-table";
import { useEffect, useId, useRef } from "react";
import { useListColumnSelection, useListSorting } from "@/lib/lists/columns";
import { compareListCellValues } from "@/lib/lists/sort";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination";
import { listColumnDefinitions } from "./columns";
import {
  type DataTableFeatures,
  type DataTableState,
  dataTableFeatures,
} from "./model";
import type { DataTableProps } from "./props";

type DataTableInstance<Row extends RowData> = ReturnType<
  typeof useTable<DataTableFeatures, Row, DataTableState>
>;

function useDataTableState<Row extends RowData>({
  columns,
  columnSelection: providedColumnSelection,
  data,
  filterColumn,
  filterValue,
  onFilterChange,
  initialSorting,
  pageSize = DEFAULT_PAGE_SIZE,
  tableKey,
}: DataTableProps<Row>) {
  const fallbackTableId = useId();
  const controlled = filterColumn !== undefined && onFilterChange !== undefined;
  const controlledFilterValue = controlled ? (filterValue ?? "") : undefined;

  const definitions = listColumnDefinitions(columns);
  const fallbackColumnSelection = useListColumnSelection(tableKey, definitions);
  const columnSelection = providedColumnSelection ?? fallbackColumnSelection;
  const { visibleIds, columnOrder } = columnSelection;

  const { sorting, setSorting } = useListSorting(
    tableKey,
    definitions.flatMap((column) =>
      column.sortable === true ? [column.id] : []
    ),
    initialSorting
  );

  const visible = new Set(visibleIds);

  const columnVisibility = Object.fromEntries(
    definitions.map((column) => [column.id, visible.has(column.id)])
  );

  const table = useTable<DataTableFeatures, Row, DataTableState>(
    {
      features: dataTableFeatures,
      key: tableKey ?? `querylane-data-table-${fallbackTableId}`,
      columns,
      data,
      defaultColumn: {
        sortUndefined: "last",
        sortFn: (left, right, id) =>
          compareListCellValues(left.getValue(id), right.getValue(id)),
      },
      enableSortingRemoval: true,
      autoResetPageIndex: false,
      state: { columnVisibility, columnOrder, sorting },
      onColumnOrderChange: (updater) => {
        columnSelection.setColumnOrder(functionalUpdate(updater, columnOrder));
      },
      onSortingChange: (updater) => {
        setSorting(functionalUpdate(updater, sorting));
      },
      initialState: {
        pagination: { pageIndex: 0, pageSize },
        sorting: initialSorting ?? [],
      },
      sortDescFirst: false,
    },
    (state) => ({
      columnOrder: state.columnOrder,
      columnFilters: state.columnFilters,
      columnVisibility: state.columnVisibility,
      pagination: state.pagination,
      sorting: state.sorting,
    })
  );

  const sortingKey = JSON.stringify(sorting);
  const filterKey = JSON.stringify(table.state.columnFilters);
  const previousPageInputsRef = useRef({ data, sortingKey, filterKey });

  useEffect(
    function resetPageAfterSortOrFilterChange() {
      const previous = previousPageInputsRef.current;

      if (
        previous.data !== data ||
        previous.sortingKey !== sortingKey ||
        previous.filterKey !== filterKey
      ) {
        table.setPageIndex(0);
      }

      previousPageInputsRef.current = { data, sortingKey, filterKey };
    },
    [table, data, sortingKey, filterKey]
  );

  useEffect(
    function syncControlledFilterValue() {
      if (!controlled || filterColumn === undefined) {
        return;
      }

      const column = table.getColumn(filterColumn);
      const currentFilterValue = column?.getFilterValue();

      const nextValue =
        controlledFilterValue === "" ? undefined : controlledFilterValue;

      if (currentFilterValue !== nextValue) {
        column?.setFilterValue(nextValue);
      }
    },
    [controlled, controlledFilterValue, filterColumn, table]
  );

  const pageCount = Math.max(1, table.getPageCount());
  const totalRows = table.getFilteredRowModel().rows.length;
  const { pageIndex, pageSize: currentPageSize } = table.state.pagination;

  useEffect(
    function clampPageToShrunkData() {
      if (pageIndex > 0 && pageIndex >= pageCount) {
        table.setPageIndex(pageCount - 1);
      }
    },
    [pageIndex, pageCount, table]
  );

  const start = pageIndex * currentPageSize + 1;
  const end = Math.min((pageIndex + 1) * currentPageSize, totalRows);

  return {
    table,
    controlled,
    sorting,
    pageCount,
    totalRows,
    pageIndex,
    currentPageSize,
    start,
    end,
  };
}

export { type DataTableInstance, useDataTableState };
