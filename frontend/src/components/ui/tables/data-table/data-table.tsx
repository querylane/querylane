import type { RowData } from "@tanstack/react-table";
import { cn } from "cn";
import { SearchEmptyState } from "@/components/section-feedback/search-empty-state";
import { PaginationFooter } from "@/components/ui/querylane/tables/pagination-footer";
import { TableCell, TableHead, TableRow } from "@/components/ui/tables/cells";
import { Table, TableBody, TableHeader } from "@/components/ui/tables/table";
import { listSortDirection } from "@/lib/lists/layout";
import { PAGE_SIZE_OPTIONS } from "@/lib/pagination";
import { DataTableControls } from "./filter";
import type { DataTableProps } from "./props";
import { SortableHeader } from "./sort-header";
import type { DataTableInstance } from "./state";
import { useDataTableState } from "./state";

const renderDataTableRow = <Row extends RowData>({
  row,
  table,
  getRowProps,
  onRowClick,
}: {
  row: ReturnType<DataTableInstance<Row>["getRowModel"]>["rows"][number];
  table: DataTableInstance<Row>;
  getRowProps: DataTableProps<Row>["getRowProps"];
  onRowClick: DataTableProps<Row>["onRowClick"];
}) => {
  const rowProps = getRowProps?.(row.original);
  const { onClick: rowPropsOnClick, ...restRowProps } = rowProps ?? {};

  const handleRowClick = (event: React.MouseEvent<HTMLTableRowElement>) => {
    rowPropsOnClick?.(event);

    if (!event.defaultPrevented) {
      onRowClick?.(row.original);
    }
  };

  const handleRowKeyDown = (
    event: React.KeyboardEvent<HTMLTableRowElement>
  ) => {
    if (onRowClick && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();

      onRowClick(row.original);
    }
  };

  return (
    <TableRow
      key={row.id}
      {...restRowProps}
      className={cn(
        "border-border",
        onRowClick && "group cursor-pointer transition-colors hover:bg-muted/50"
      )}
      onClick={handleRowClick}
      onKeyDown={handleRowKeyDown}
      role={onRowClick ? "button" : undefined}
      tabIndex={onRowClick ? 0 : undefined}
    >
      {row.getVisibleCells().map((cell) => (
        <TableCell
          className={cn(cell.column.columnDef.meta?.cellClassName)}
          key={cell.id}
        >
          <table.FlexRender cell={cell} />
        </TableCell>
      ))}
    </TableRow>
  );
};

const DataTable = <Row extends RowData>(props: DataTableProps<Row>) => {
  const {
    emptyResourceName = "results",
    onRowClick,
    getRowProps,
    tableClassName,
  } = props;

  const {
    table,
    controlled,
    sorting,
    pageCount,
    totalRows,
    pageIndex,
    currentPageSize,
    start,
    end,
  } = useDataTableState(props);

  const renderHeader = (
    header: ReturnType<typeof table.getHeaderGroups>[number]["headers"][number]
  ) => {
    let content: React.ReactNode = null;

    if (!header.isPlaceholder) {
      content =
        typeof header.column.columnDef.header === "string" &&
        header.column.getCanSort() ? (
          <SortableHeader column={header.column}>
            {header.column.columnDef.header}
          </SortableHeader>
        ) : (
          <table.FlexRender header={header} />
        );
    }

    return (
      <TableHead
        aria-label={
          typeof header.column.columnDef.header === "string"
            ? header.column.columnDef.header
            : undefined
        }
        aria-sort={listSortDirection(header.column.id, sorting)}
        className={cn(
          "text-xs text-muted-foreground",
          header.column.columnDef.meta?.headerClassName
        )}
        key={header.id}
      >
        {content}
      </TableHead>
    );
  };

  const nextPage = () => {
    table.nextPage();
  };

  const previousPage = () => {
    table.previousPage();
  };

  const changePageSize = (size: number) => {
    table.setPageSize(size);
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <DataTableControls controlled={controlled} props={props} table={table} />

      <div
        className="overflow-hidden rounded-lg border border-border"
        data-agent-hidden={true}
      >
        <Table className={tableClassName}>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow
                className="border-border hover:bg-transparent"
                key={headerGroup.id}
              >
                {headerGroup.headers.map(renderHeader)}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow className="border-border">
                <TableCell
                  className="p-0"
                  colSpan={table.getVisibleLeafColumns().length}
                >
                  <SearchEmptyState
                    className="min-h-24 py-8"
                    resourceName={emptyResourceName}
                  />
                </TableCell>
              </TableRow>
            ) : (
              table
                .getRowModel()
                .rows.map((row) =>
                  renderDataTableRow({ row, table, getRowProps, onRowClick })
                )
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        {totalRows > 0 ? (
          <span className="shrink-0 tabular-nums">
            Showing {start}&ndash;{end} of {totalRows}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <PaginationFooter
            hasNext={table.getCanNextPage()}
            hasPrev={table.getCanPreviousPage()}
            onNext={nextPage}
            onPageSizeChange={changePageSize}
            onPrev={previousPage}
            pageLabel={`Page ${pageIndex + 1} of ${pageCount}`}
            pageSize={currentPageSize}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
          />
        </div>
      </div>
    </div>
  );
};

export { DataTable };
