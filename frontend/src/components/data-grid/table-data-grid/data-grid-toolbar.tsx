import { cn } from "cn";
import { Maximize2, Minimize2, X } from "lucide-react";
import { useState } from "react";
import type { SortColumn } from "react-data-grid";
import { SortPopover } from "@/components/data-grid/table-data-grid/columns/sort-popover";
import { ColumnsPopover } from "@/components/data-grid/table-data-grid/columns/visibility";
import { FilterChips } from "@/components/data-grid/table-data-grid/filter/chips";
import { FilterPopover } from "@/components/data-grid/table-data-grid/filter/popover";
import { SelectionActions } from "@/components/data-grid/table-data-grid/selection/actions";
import { RefreshControl } from "@/components/ui/buttons/refresh-control";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Badge } from "@/components/ui/querylane/content/badge";
import type { ExportFormat } from "@/features/data-explorer/table-data/export/file-details";
import type { TableFilterRule } from "@/features/data-explorer/table-data/filters/filter-state";
import type { TableFilterLogic } from "@/features/data-explorer/table-data/filters/logic";
import { isNonEmptyString } from "@/lib/value-guards";
import type { TableResultColumn } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

interface DataGridToolbarProps {
  allowSqlExport?: boolean | undefined;
  className?: string | undefined;
  columnOrder: readonly string[];
  columns: TableResultColumn[];
  fetchVisibleColumns?: boolean | undefined;
  filterLogic?: TableFilterLogic | undefined;
  filterRules?: TableFilterRule[] | undefined;
  filterTitle?: string | undefined;
  hiddenColumnKeys: ReadonlySet<string>;
  isColumnLayoutCustomized: boolean;
  isExpanded?: boolean | undefined;
  isFetching: boolean;
  lastFetchedLabel?: string | undefined;
  onClearSelection: () => void;
  onColumnLayoutReset: () => void;
  onColumnOrderChange: (columnOrder: string[]) => void;
  onColumnVisibilityChange: (columnKey: string, visible: boolean) => void;
  onCopySelection: (format: ExportFormat) => void;
  onExportSelection: (format: ExportFormat) => void;
  /** Omit when rows are not fetched by column (hides the toggle). */
  onFetchVisibleColumnsChange?: ((enabled: boolean) => void) | undefined;
  /** Omit for results that cannot be filtered server-side (hides filters). */
  onFilterChange?:
    | ((nextRules: TableFilterRule[], nextLogic?: TableFilterLogic) => void)
    | undefined;
  /** Omit for results that cannot be re-read (hides refresh). */
  onRefresh?: (() => Promise<unknown> | undefined) | undefined;
  onSortChange: (next: SortColumn[]) => void;
  onToggleExpanded?: (() => void) | undefined;
  selectedCount: number;
  sortColumns: SortColumn[];
}

const NO_FILTER_RULES: TableFilterRule[] = [];

const DataGridExpandToggle = ({
  isExpanded,
  onToggleExpanded,
}: {
  isExpanded: boolean;
  onToggleExpanded: (() => void) | undefined;
}) => {
  if (!onToggleExpanded) {
    return null;
  }

  const label = isExpanded ? "Collapse" : "Expand";

  return (
    <Button
      aria-label={`${label} data grid`}
      onClick={onToggleExpanded}
      size="sm"
      title={`${label} data grid`}
      type="button"
      variant="outline"
    >
      {isExpanded ? (
        <Minimize2 className="size-3.5" />
      ) : (
        <Maximize2 className="size-3.5" />
      )}
      {label}
    </Button>
  );
};

const ActiveSortSummary = ({ summary }: { summary: string | null }) => {
  if (!isNonEmptyString(summary)) {
    return null;
  }

  return (
    <Badge
      aria-label="Active sort summary"
      className="hidden h-8 max-w-[min(34rem,42cqw)] min-w-0 justify-start @3xl/data-grid-toolbar:inline-flex"
      presentation="grid-count"
      render={<fieldset />}
      title={`Active sort: ${summary}`}
      variant="outline"
    >
      <span className="shrink-0 font-medium text-foreground">Sort</span>
      <span className="min-w-0 truncate font-mono text-xs">{summary}</span>
    </Badge>
  );
};

const SelectionSummary = ({
  allowSqlExport,
  onClearSelection,
  onCopySelection,
  onExportSelection,
  selectedCount,
}: Pick<
  DataGridToolbarProps,
  | "allowSqlExport"
  | "onClearSelection"
  | "onCopySelection"
  | "onExportSelection"
  | "selectedCount"
>) => {
  if (selectedCount === 0) {
    return null;
  }

  return (
    <>
      <span className="font-medium text-foreground">
        {selectedCount.toLocaleString()} selected
      </span>
      <Button
        aria-label="Clear selection"
        className="size-7"
        onClick={onClearSelection}
        presentation="unpadded"
        size="sm"
        type="button"
        variant="ghost"
      >
        <X className="size-3.5" />
      </Button>
      <SelectionActions
        allowSql={allowSqlExport}
        disabled={false}
        onCopy={onCopySelection}
        onExport={onExportSelection}
      />
    </>
  );
};

const DataGridToolbar = ({
  allowSqlExport = true,
  className,
  columnOrder,
  columns,
  fetchVisibleColumns = false,
  hiddenColumnKeys,
  isColumnLayoutCustomized,
  filterTitle,
  filterLogic = "and",
  filterRules = NO_FILTER_RULES,
  isExpanded = false,
  isFetching,
  lastFetchedLabel = "Not fetched yet",
  onClearSelection,
  onColumnVisibilityChange,
  onCopySelection,
  onExportSelection,
  onFetchVisibleColumnsChange,
  onFilterChange,
  onColumnOrderChange,
  onColumnLayoutReset,
  onRefresh,
  onSortChange,
  onToggleExpanded,
  selectedCount,
  sortColumns,
}: DataGridToolbarProps) => {
  const [popoverBoundary, setPopoverBoundary] = useState<HTMLDivElement | null>(
    null
  );

  const sortSummary =
    sortColumns.length > 0
      ? sortColumns
          .map((sort) => `${sort.columnKey} ${sort.direction}`)
          .join(", ")
      : null;

  return (
    <div
      className={cn(
        "@container/data-grid-toolbar relative flex min-h-9 flex-col justify-center gap-2",
        className
      )}
      data-querylane-slot="data-grid-popover-boundary"
      ref={setPopoverBoundary}
    >
      <div className="flex flex-wrap items-center gap-2">
        {onFilterChange ? (
          <FilterPopover
            columns={columns}
            logic={filterLogic}
            onChange={onFilterChange}
            popoverBoundary={popoverBoundary}
            rules={filterRules}
            title={filterTitle}
          />
        ) : null}
        <SortPopover
          columns={columns}
          onChange={onSortChange}
          popoverBoundary={popoverBoundary}
          sortColumns={sortColumns}
        />
        <ColumnsPopover
          columnOrder={columnOrder}
          columns={columns}
          fetchVisibleColumns={fetchVisibleColumns}
          hiddenColumnKeys={hiddenColumnKeys}
          isCustomized={isColumnLayoutCustomized}
          onFetchVisibleColumnsChange={onFetchVisibleColumnsChange}
          onOrderChange={onColumnOrderChange}
          onReset={onColumnLayoutReset}
          onVisibilityChange={onColumnVisibilityChange}
          popoverBoundary={popoverBoundary}
        />
        <DataGridExpandToggle
          isExpanded={isExpanded}
          onToggleExpanded={onToggleExpanded}
        />
        <ActiveSortSummary summary={sortSummary} />

        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <SelectionSummary
            allowSqlExport={allowSqlExport}
            onClearSelection={onClearSelection}
            onCopySelection={onCopySelection}
            onExportSelection={onExportSelection}
            selectedCount={selectedCount}
          />
          {onRefresh ? (
            <RefreshControl
              ariaLabel="Refresh rows"
              className="-me-1"
              isRefreshing={isFetching}
              lastFetchedLabel={lastFetchedLabel}
              onRefresh={onRefresh}
            />
          ) : null}
        </div>
      </div>
      {onFilterChange ? (
        <FilterChips
          logic={filterLogic}
          onChange={onFilterChange}
          rules={filterRules}
        />
      ) : null}
    </div>
  );
};

export { DataGridToolbar };
