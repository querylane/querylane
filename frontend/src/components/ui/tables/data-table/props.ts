import type { RowData, SortingState } from "@tanstack/react-table";
import type { useListColumnSelection } from "@/lib/lists/columns";
import type { PageSize } from "@/lib/pagination";
import type { DataTableColumnDef } from "./model";

interface DataTableFilterProps {
  onChange: (value: string) => void;
  placeholder?: string;
  value: string;
}

type DataTableRowProps = Pick<
  React.HTMLAttributes<HTMLTableRowElement>,
  "onClick" | "onFocus" | "onMouseEnter"
>;

interface DataTableProps<Row extends RowData> {
  /** Externally owned column order, shared with the caller. */
  columnSelection?: ReturnType<typeof useListColumnSelection>;
  columns: DataTableColumnDef<Row>[];
  data: Row[];
  emptyResourceName?: string;
  filterColumn?: string;
  filterPlaceholder?: string;
  filterValue?: string;
  getRowProps?: (row: Row) => DataTableRowProps;
  initialSorting?: SortingState;
  /**
   * When set, renders a refresh button + last-fetched label on the right of the
   * toolbar. The quicksearch (if `filterColumn` is set) moves to the left to
   * balance the row, matching the data grid toolbar.
   */
  isRefreshing?: boolean;
  lastFetchedLabel?: string;
  onFilterChange?: (value: string) => void;
  onRefresh?: () => Promise<unknown> | undefined;
  onRowClick?: (row: Row) => void;
  pageSize?: PageSize | undefined;
  renderToolbarFilters?: (() => React.ReactNode) | undefined;
  tableClassName?: string | undefined;
  tableKey?: string;
  toolbarFilters?: React.ReactNode;
}

export type { DataTableFilterProps, DataTableProps, DataTableRowProps };
