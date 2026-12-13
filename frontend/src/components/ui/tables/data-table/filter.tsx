import type { RowData } from "@tanstack/react-table";
import { Search } from "lucide-react";
import { RefreshControl } from "@/components/ui/buttons/refresh-control";
import { Input } from "@/components/ui/forms/input";
import type { DataTableFilterProps, DataTableProps } from "./props";
import type { DataTableInstance } from "./state";

function filterText(value: unknown) {
  return typeof value === "string" ? value : "";
}

function DataTableFilter({
  onChange,
  placeholder = "Filter...",
  value,
}: DataTableFilterProps) {
  return (
    <div className="relative w-52 max-w-full shrink-0">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        aria-label={placeholder}
        className="h-8 pl-8 text-sm"
        name="table-filter"
        onValueChange={onChange}
        placeholder={placeholder}
        value={value}
      />
    </div>
  );
}

function DataTableControls<Row extends RowData>({
  props,
  table,
  controlled,
}: {
  props: DataTableProps<Row>;
  table: DataTableInstance<Row>;
  controlled: boolean;
}) {
  const {
    filterColumn,
    filterPlaceholder = "Filter…",
    isRefreshing,
    lastFetchedLabel,
    onRefresh,
    renderToolbarFilters,
    toolbarFilters,
  } = props;

  const quicksearch =
    filterColumn !== undefined && filterColumn !== "" && !controlled ? (
      <DataTableFilter
        onChange={(value) =>
          table.getColumn(filterColumn)?.setFilterValue(value)
        }
        placeholder={filterPlaceholder}
        value={filterText(table.getColumn(filterColumn)?.getFilterValue())}
      />
    ) : null;

  const showRefresh = onRefresh !== undefined && lastFetchedLabel !== undefined;

  const refreshControl = showRefresh ? (
    <RefreshControl
      className="text-xs text-muted-foreground"
      isRefreshing={isRefreshing}
      labelClassName="sm:not-sr-only"
      lastFetchedLabel={lastFetchedLabel}
      onRefresh={onRefresh}
    />
  ) : null;

  const toolbarFilterContent = renderToolbarFilters
    ? renderToolbarFilters()
    : toolbarFilters;

  const toolbarControls =
    quicksearch !== null || Boolean(toolbarFilterContent) ? (
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {quicksearch}
        {toolbarFilterContent}
      </div>
    ) : null;

  const hasToolbar = Boolean(toolbarControls ?? refreshControl);

  return hasToolbar ? (
    <div className="flex min-h-8 min-w-0 items-start gap-2">
      {toolbarControls}
      <div className="ms-auto flex shrink-0 items-center gap-2">
        {refreshControl}
      </div>
    </div>
  ) : null;
}

export { DataTableControls, DataTableFilter };
