import type { RowData } from "@tanstack/react-table";
import { Search } from "lucide-react";
import { RefreshControl } from "@/components/ui/buttons/refresh-control";
import { Input } from "@/components/ui/forms/input";
import { isNonEmptyString } from "@/lib/value-guards";
import type { DataTableFilterProps, DataTableProps } from "./props";
import type { DataTableInstance } from "./state";

const filterText = (value: unknown) => (typeof value === "string" ? value : "");

const DataTableFilter = ({
  onChange,
  placeholder = "Filter...",
  value,
}: DataTableFilterProps) => (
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

const DataTableControls = <Row extends RowData>({
  props,
  table,
  controlled,
}: {
  props: DataTableProps<Row>;
  table: DataTableInstance<Row>;
  controlled: boolean;
}) => {
  const {
    filterColumn,
    filterPlaceholder = "Filter…",
    isRefreshing,
    lastFetchedLabel,
    onRefresh,
    renderToolbarFilters,
    toolbarFilters,
  } = props;

  const hasQuicksearch = isNonEmptyString(filterColumn) && !controlled;

  const quicksearchColumn = hasQuicksearch
    ? table.getColumn(filterColumn)
    : undefined;

  const updateQuicksearch = (value: string) => {
    if (hasQuicksearch) {
      table.getColumn(filterColumn)?.setFilterValue(value);
    }
  };

  const quicksearch = hasQuicksearch ? (
    <DataTableFilter
      onChange={updateQuicksearch}
      placeholder={filterPlaceholder}
      value={filterText(quicksearchColumn?.getFilterValue())}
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

  const hasToolbarFilters = Boolean(toolbarFilterContent);

  const toolbarControls =
    quicksearch !== null || hasToolbarFilters ? (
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
};

export { DataTableControls, DataTableFilter };
