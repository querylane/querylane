import type { RowData } from "@tanstack/react-table";
import { cn } from "cn";
import { RefreshCw, X } from "lucide-react";
import { EmptyStatePanel } from "@/components/section-feedback/empty-state-panel";
import { AppInlineError } from "@/components/shell/errors/error-view";
import { Skeleton } from "@/components/ui/feedback/skeleton";
import { Button } from "@/components/ui/querylane/buttons/button";
import { DataTable } from "@/components/ui/tables/data-table/data-table";
import { DataTableFacetedFilter } from "@/components/ui/tables/data-table/facet-filter";
import type { DataTableColumnDef } from "@/components/ui/tables/data-table/model";
import type { PillTone } from "@/features/data-explorer/explorer-table-detail/labels";
import { PILL_TONE_CLASSES } from "@/features/data-explorer/explorer-table-detail/labels";
import type { MetadataToolbar } from "@/features/data-explorer/explorer-table-detail/metadata";
import type { FacetFilterDefinition } from "@/features/data-explorer/explorer-table-detail/options";
import { TABLE_DETAIL_TAB_DEFINITIONS } from "@/features/data-explorer/explorer-table-detail/options";
import type { QueryErrorResult } from "@/features/data-explorer/explorer-table-detail/query-state";
import type { TableDetailTab } from "@/features/data-explorer/explorer-table-detail/tab";
import { useMinimumSpin } from "@/hooks/use-minimum-spin";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { handleAsyncAction } from "@/lib/ui-action";

const SKELETON_ROW_COUNT = 6;

const SKELETON_ROW_IDS = Array.from(
  { length: SKELETON_ROW_COUNT },
  (_, index) => `skeleton-row-${index}`
);

const FacetFilterBar = ({ filters }: { filters: FacetFilterDefinition[] }) => {
  const visibleFilters = filters.filter((filter) => filter.options.length > 0);

  const hasActiveFilter = visibleFilters.some(
    (filter) => filter.selectedValues.length > 0
  );

  if (visibleFilters.length === 0) {
    return null;
  }

  const clearFacetFilters = () => {
    for (const filter of visibleFilters) {
      filter.handleSelectedValuesChange([]);
    }
  };

  return (
    <div
      className="flex min-w-0 flex-wrap items-center gap-2"
      data-querylane-slot="facet-filter-bar"
    >
      {visibleFilters.map((filter) => (
        <DataTableFacetedFilter
          key={filter.label}
          onSelectedValuesChange={filter.handleSelectedValuesChange}
          options={filter.options}
          selectedValues={filter.selectedValues}
          title={filter.label}
        />
      ))}
      {hasActiveFilter ? (
        <Button
          className="h-8"
          onClick={clearFacetFilters}
          presentation="compact"
          size="sm"
          type="button"
          variant="ghost"
        >
          <X data-icon="inline-start" />
          Reset
        </Button>
      ) : null}
    </div>
  );
};

const Pill = ({
  children,
  mono,
  size = "md",
  title,
  tone,
}: {
  children: React.ReactNode;
  mono?: boolean | undefined;
  size?: "md" | "sm" | undefined;
  title?: string | undefined;
  tone: PillTone;
}) => (
  <span
    className={cn(
      "inline-flex items-center rounded font-semibold tracking-wider uppercase",
      size === "md" && "h-5 px-1.5 text-(length:--text-micro)",
      size === "sm" && "h-4 px-1 font-mono text-(length:--text-micro-sm)",
      mono === true && "font-mono tracking-normal normal-case",
      PILL_TONE_CLASSES[tone]
    )}
    title={title}
  >
    {children}
  </span>
);

const TabSkeleton = () => (
  <div className="flex flex-col gap-1 rounded-md border p-2">
    {SKELETON_ROW_IDS.map((rowId) => (
      <Skeleton className="h-6 w-full" key={rowId} />
    ))}
  </div>
);

const TabError = ({
  errors,
  onRetry,
  tab,
}: {
  errors: QueryErrorResult[];
  onRetry: () => Promise<unknown>;
  tab: TableDetailTab;
}) => {
  if (errors.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {errors.map((queryError) => (
        <AppInlineError
          error={normalizeAppUiError(queryError.error, {
            action: `load_${tab}_metadata`,
            area: `data-explorer.table-detail.${tab}`,
            endpoint: queryError.endpoint,
            source: "query",
            surface: "inline",
          })}
          key={`${queryError.label}-${queryError.endpoint ?? "unknown"}`}
          onRetry={onRetry}
          retryLabel="Retry"
        />
      ))}
    </div>
  );
};

type EmptyResourceCategory = Exclude<TableDetailTab, "data">;

const EMPTY_RESOURCE_COPY: Record<
  EmptyResourceCategory,
  { description: string; title: string }
> = {
  columns: {
    description: "No column metadata was returned for this table.",
    title: "No columns",
  },
  constraints: {
    description:
      "No primary key, foreign key, unique, check, or exclusion constraints were found.",
    title: "No constraints",
  },
  definition: {
    description: "Schema document metadata is not available for this table.",
    title: "No definition",
  },
  indexes: {
    description:
      "This table does not define secondary or primary-key indexes in the current catalog snapshot.",
    title: "No indexes",
  },
  keys: {
    description:
      "No primary, foreign, unique, or secondary index keys were found for this table.",
    title: "No keys",
  },
  partitions: {
    description:
      "Partition metadata appears for partitioned parent tables and child partitions.",
    title: "Table is not partitioned",
  },
  policies: {
    description: "Row-level security policies are not defined for this table.",
    title: "No policies",
  },
  triggers: {
    description: "No triggers are attached to this table.",
    title: "No triggers",
  },
};

const TableResourceEmptyState = ({
  category,
  toolbar,
}: {
  category: EmptyResourceCategory;
  toolbar: MetadataToolbar;
}) => {
  const isSpinning = useMinimumSpin(toolbar.isRefreshing);
  const copy = EMPTY_RESOURCE_COPY[category];
  const Icon = TABLE_DETAIL_TAB_DEFINITIONS[category].icon;

  const refreshResources = () => {
    handleAsyncAction(async () => await toolbar.handleRefresh())();
  };

  return (
    <div data-empty-category={category}>
      <EmptyStatePanel
        className="min-h-[220px]"
        description={copy.description}
        headingLevel="h3"
        icon={Icon}
        title={copy.title}
      >
        <div className="flex flex-col items-center gap-2">
          <Button
            disabled={toolbar.isRefreshing}
            onClick={refreshResources}
            size="sm"
            type="button"
            variant="outline"
          >
            <RefreshCw
              aria-hidden="true"
              className={cn(
                "size-3.5",
                isSpinning && "animate-spin motion-reduce:animate-none"
              )}
            />
            Refresh
          </Button>
          <span aria-live="polite" className="text-xs text-muted-foreground">
            {toolbar.lastFetchedLabel}
          </span>
        </div>
      </EmptyStatePanel>
    </div>
  );
};

const MetadataTabResult = <Row extends RowData>({
  category,
  columns,
  data,
  filterColumn,
  filterPlaceholder,
  filters,
  hasUnfilteredData = false,
  tableKey,
  toolbar,
}: {
  category: EmptyResourceCategory;
  columns: DataTableColumnDef<Row>[];
  data: Row[];
  filterColumn: string;
  filterPlaceholder: string;
  filters?: React.ReactNode;
  hasUnfilteredData?: boolean | undefined;
  tableKey: string;
  toolbar: MetadataToolbar;
}) => {
  if (data.length === 0 && !hasUnfilteredData) {
    return <TableResourceEmptyState category={category} toolbar={toolbar} />;
  }

  return (
    <div className="flex flex-col gap-3">
      <DataTable
        columns={columns}
        data={data}
        filterColumn={filterColumn}
        filterPlaceholder={filterPlaceholder}
        isRefreshing={toolbar.isRefreshing}
        lastFetchedLabel={toolbar.lastFetchedLabel}
        onRefresh={toolbar.handleRefresh}
        tableKey={tableKey}
        toolbarFilters={filters}
      />
    </div>
  );
};

export {
  FacetFilterBar,
  MetadataTabResult,
  Pill,
  TabError,
  TableResourceEmptyState,
  TabSkeleton,
};
