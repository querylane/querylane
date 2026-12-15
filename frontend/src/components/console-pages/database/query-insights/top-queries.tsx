"use client";

import { useState } from "react";
import {
  CardShell,
  MetricUnavailableNotice,
} from "@/components/console-pages/database/query-insights/insight-card";
import type { MeanFilterValue } from "@/components/console-pages/database/query-insights/mean-filter";
import {
  MEAN_FILTER_OPTIONS,
  meanFilterFromSelectedValues,
  meanFilterThreshold,
} from "@/components/console-pages/database/query-insights/mean-filter";
import type { QueryPageSize } from "@/components/console-pages/database/query-insights/pagination-model";
import { queryPageCount } from "@/components/console-pages/database/query-insights/pagination-model";
import type { QueryKindFilter } from "@/components/console-pages/database/query-insights/query-classification";
import {
  QUERY_KIND_FILTER_OPTIONS,
  queryKindFromSelectedValues,
} from "@/components/console-pages/database/query-insights/query-classification";
import { TOP_QUERY_COLUMNS } from "@/components/console-pages/database/query-insights/query-columns";
import type { IndexedQueryRuntimeInsight } from "@/components/console-pages/database/query-insights/query-filtering";
import { filterQueries } from "@/components/console-pages/database/query-insights/query-filtering";
import { QueryPaginationFooter } from "@/components/console-pages/database/query-insights/query-pagination";
import { TopQueriesTable } from "@/components/console-pages/database/query-insights/query-table";
import {
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/querylane/content/card/heading";
import { DataTableFilterToolbar } from "@/components/ui/tables/data-table/filter-toolbar";
import type { DataTableFilterFacet } from "@/components/ui/tables/data-table/filter-types";
import { useListColumnSelection, useListSorting } from "@/lib/lists/columns";
import { sortListRows } from "@/lib/lists/sort";
import {
  DEFAULT_PAGE_SIZE,
  pageIndexForPageSizeChange,
} from "@/lib/pagination";
import { queryInsightLabel } from "@/lib/query/insights";
import type { Status } from "@/protogen/google/rpc/status_pb";
import type { DatabaseQueryInsights } from "@/protogen/querylane/console/v1alpha1/database_pb";

const TopQueriesCard = ({
  insights,
  onRetry,
  onSelectQuery,
  partialError,
  selectedQueryKey,
}: {
  insights: DatabaseQueryInsights;
  onRetry: () => Promise<unknown>;
  onSelectQuery: (query: IndexedQueryRuntimeInsight | null) => void;
  partialError: Status | undefined;
  selectedQueryKey: string | null;
}) => {
  const columnSelection = useListColumnSelection(
    "database-top-queries",
    TOP_QUERY_COLUMNS
  );

  const sortState = useListSorting(
    "database-top-queries",
    TOP_QUERY_COLUMNS.map((column) => column.id)
  );

  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<QueryKindFilter>("all");
  const [meanFilter, setMeanFilter] = useState<MeanFilterValue>("any");
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState<QueryPageSize>(DEFAULT_PAGE_SIZE);

  const queries = sortListRows(
    filterQueries({
      kind,
      meanThreshold: meanFilterThreshold(meanFilter),
      queries: insights.topQueries,
      search,
    }),
    sortState.sorting,
    {
      query: (row) => queryInsightLabel(row.query),
      calls: (row) => row.query.calls,
      mean: (row) => row.query.meanTimeMs,
      total: (row) => row.query.totalTimeMs,
      relative: (row) => row.query.totalTimeRatio,
    }
  );

  const pageCount = queryPageCount(queries.length, pageSize);
  const safePageIndex = Math.min(pageIndex, pageCount - 1);
  const pageStart = safePageIndex * pageSize;
  const pagedQueries = queries.slice(pageStart, pageStart + pageSize);

  const handleSearchChange = (value: string) => {
    setSearch(value);

    setPageIndex(0);

    onSelectQuery(null);
  };

  const handleKindChange = (value: QueryKindFilter) => {
    setKind(value);

    setPageIndex(0);

    onSelectQuery(null);
  };

  const handleMeanFilterChange = (value: MeanFilterValue) => {
    setMeanFilter(value);

    setPageIndex(0);

    onSelectQuery(null);
  };

  const handlePageSizeChange = (value: QueryPageSize) => {
    setPageIndex(
      pageIndexForPageSizeChange({
        nextPageSize: value,
        pageIndex: safePageIndex,
        pageSize,
      })
    );

    setPageSize(value);

    onSelectQuery(null);
  };

  const handlePreviousPage = () => {
    setPageIndex(Math.max(0, safePageIndex - 1));

    onSelectQuery(null);
  };

  const handleNextPage = () => {
    setPageIndex(Math.min(pageCount - 1, safePageIndex + 1));

    onSelectQuery(null);
  };

  const facets = [
    {
      label: "Type",
      onChange: (values: string[]) => {
        handleKindChange(queryKindFromSelectedValues(values));
      },
      options: QUERY_KIND_FILTER_OPTIONS,
      selected: kind === "all" ? [] : [kind],
      singleSelect: true,
    },
    {
      label: "Mean",
      onChange: (values: string[]) => {
        handleMeanFilterChange(meanFilterFromSelectedValues(values));
      },
      options: MEAN_FILTER_OPTIONS,
      selected: meanFilter === "any" ? [] : [meanFilter],
      singleSelect: true,
    },
  ] satisfies DataTableFilterFacet[];

  const handleClearAll = () => {
    setSearch("");

    setKind("all");

    setMeanFilter("any");

    setPageIndex(0);

    onSelectQuery(null);
  };

  return (
    <CardShell>
      <CardHeader presentation="insights-stacked">
        <div className="flex flex-wrap items-start gap-3">
          <div>
            <CardTitle>Top queries by total time</CardTitle>
            <CardDescription>
              pg_stat_statements entries sorted by cumulative runtime.
            </CardDescription>
          </div>
        </div>
        {insights.queryStatsAvailable ? (
          <div className="flex min-w-0 items-start gap-2">
            <DataTableFilterToolbar
              className="flex-1"
              dataSlot="query-insights-filter-bar"
              facets={facets}
              onClearAll={handleClearAll}
              onSearchChange={handleSearchChange}
              searchPlaceholder="Search queries…"
              searchValue={search}
            />
          </div>
        ) : null}
      </CardHeader>
      {insights.queryStatsAvailable ? (
        <TopQueriesTable
          columnSelection={columnSelection}
          onSelectQuery={onSelectQuery}
          queries={pagedQueries}
          selectedQueryKey={selectedQueryKey}
          sortState={sortState}
        />
      ) : (
        <MetricUnavailableNotice
          fallback="Query statistics are unavailable for this database. Check that pg_stat_statements is installed and queryable."
          onRetry={onRetry}
          retryLabel="Retry query statistics"
          status={partialError}
          title="Query statistics unavailable"
        />
      )}
      {insights.queryStatsAvailable ? (
        <QueryPaginationFooter
          onNextPage={handleNextPage}
          onPageSizeChange={handlePageSizeChange}
          onPreviousPage={handlePreviousPage}
          pageCount={pageCount}
          pageIndex={safePageIndex}
          pageSize={pageSize}
          totalRows={queries.length}
        />
      ) : null}
    </CardShell>
  );
};

export { TopQueriesCard };
