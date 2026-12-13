"use client";

import { anyUnpack } from "@bufbuild/protobuf/wkt";
import { ChartNoAxesColumnIncreasing } from "lucide-react";
import { type ReactNode, type RefObject, useRef, useState } from "react";
import {
  CardShell,
  MetricUnavailableNotice,
} from "@/components/console-pages/database/query-insights/insight-card";
import { QueryDetailPanel } from "@/components/console-pages/database/query-insights/query-detail";
import { indexQueries } from "@/components/console-pages/database/query-insights/query-filtering";
import {
  createQuerySelection,
  findSelectedQuery,
  type QuerySelection,
} from "@/components/console-pages/database/query-insights/query-selection";
import {
  SequentialScanHotspotsCard,
  TableCacheHitCard,
} from "@/components/console-pages/database/query-insights/table-metrics";
import { TopQueriesCard } from "@/components/console-pages/database/query-insights/top-queries";
import { AutovacuumPrioritiesCard } from "@/components/console-pages/instance/health/autovacuum-priorities-card";
import { EmptyState } from "@/components/section-feedback/empty-state";
import { AppInlineError } from "@/components/shell/errors/error-view";
import { useGetDatabaseQueryInsightsQuery } from "@/hooks/api/database/insights";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { buildDatabaseName } from "@/lib/resources/names";
import { cn } from "@/lib/utils";
import { ErrorInfoSchema } from "@/protogen/google/rpc/error_details_pb";
import type { Status } from "@/protogen/google/rpc/status_pb";
import type { DatabaseQueryInsights } from "@/protogen/querylane/console/v1alpha1/database_pb";

type QueryInsightMetric = "query_stats" | "table_stats";

type QueryInsightPartialErrors = Partial<Record<QueryInsightMetric, Status>>;

function getQueryInsightPartialErrors(partialErrors: Status[]) {
  const errors: QueryInsightPartialErrors = {};

  for (const partialError of partialErrors) {
    for (const detail of partialError.details) {
      let errorInfo: ReturnType<typeof anyUnpack<typeof ErrorInfoSchema>>;

      try {
        errorInfo = anyUnpack(detail, ErrorInfoSchema);
      } catch {
        errorInfo = undefined;
      }

      const metric = errorInfo?.metadata["metric"];

      if (metric === "query_stats" || metric === "table_stats") {
        errors[metric] = partialError;
      }
    }
  }

  return errors;
}

function focusQueryDetailOnSmallScreens(
  panelRef: RefObject<HTMLElement | null>
) {
  if (!globalThis.matchMedia?.("(max-width: 1023px)").matches) {
    return;
  }

  globalThis.requestAnimationFrame(function focusQueryDetail() {
    panelRef.current?.focus({ preventScroll: true });

    panelRef.current?.scrollIntoView({ block: "start" });
  });
}

function QueryInsightsEmptyState() {
  return (
    <div className="rounded-xl border border-border bg-card p-8">
      <EmptyState
        description="Query insights need pg_stat_statements or PostgreSQL table statistics. Install the extension or grant stats access, then refresh this page."
        icon={ChartNoAxesColumnIncreasing}
        title="No query insights yet"
      />
    </div>
  );
}

function QueryInsightsContent({
  insights,
  onRetry,
  partialErrors,
}: {
  insights: DatabaseQueryInsights;
  onRetry: () => Promise<unknown>;
  partialErrors: QueryInsightPartialErrors;
}) {
  const [selectedQuerySelection, setSelectedQuerySelection] =
    useState<QuerySelection | null>(() => {
      const [firstQuery] = indexQueries(insights.topQueries);

      return firstQuery
        ? createQuerySelection(firstQuery, insights.topQueries)
        : null;
    });

  const detailPanelRef = useRef<HTMLElement>(null);

  const selectedQuery = findSelectedQuery({
    queries: insights.topQueries,
    selection: selectedQuerySelection,
  });

  const selectedQueryKey = selectedQuery
    ? (selectedQuerySelection?.selectionKey ?? null)
    : null;

  const hasAnyStats =
    insights.queryStatsAvailable ||
    insights.tableStatsAvailable ||
    Boolean(insights.autovacuumPriorities);

  if (!hasAnyStats && Object.keys(partialErrors).length === 0) {
    return <QueryInsightsEmptyState />;
  }

  return (
    <div
      className={cn(
        "grid items-start gap-4",
        selectedQuery && "lg:grid-cols-[minmax(0,1fr)_360px]"
      )}
    >
      <div className="min-w-0 lg:col-start-1">
        <TopQueriesCard
          insights={insights}
          onRetry={onRetry}
          onSelectQuery={(query) => {
            if (query) {
              setSelectedQuerySelection(
                createQuerySelection(query, insights.topQueries)
              );

              focusQueryDetailOnSmallScreens(detailPanelRef);

              return;
            }

            setSelectedQuerySelection(null);
          }}
          partialError={partialErrors.query_stats}
          selectedQueryKey={selectedQueryKey}
        />
      </div>
      <AutovacuumPrioritiesCard priorities={insights.autovacuumPriorities} />
      <QueryDetailPanel
        className="lg:col-start-2 lg:row-span-2 lg:row-start-1"
        onClose={() => {
          setSelectedQuerySelection(null);
        }}
        panelRef={detailPanelRef}
        query={selectedQuery}
      />
      <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(20rem,100%),1fr))] gap-4 lg:col-start-1">
        {insights.tableStatsAvailable ? (
          <>
            <SequentialScanHotspotsCard
              hotspots={insights.sequentialScanHotspots}
            />
            <TableCacheHitCard cacheHits={insights.tableCacheHits} />
          </>
        ) : (
          <CardShell className="col-span-full">
            <MetricUnavailableNotice
              fallback="Table statistics are unavailable for this database."
              onRetry={onRetry}
              retryLabel="Retry table statistics"
              status={partialErrors.table_stats}
              title="Table statistics unavailable"
            />
          </CardShell>
        )}
      </div>
    </div>
  );
}

function DatabaseQueryInsightsError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => Promise<unknown>;
}) {
  return (
    <AppInlineError
      error={normalizeAppUiError(error, {
        action: "load_query_insights",
        area: "console.database.query-insights",
        endpoint: "DatabaseQueryInsights",
        source: "query",
        surface: "inline",
      })}
      onRetry={onRetry}
    />
  );
}

function DatabaseInsightsLoadingState() {
  return (
    <div className="grid gap-4">
      <div className="space-y-2">
        <div className="h-7 w-48 rounded bg-muted" />
        <div className="h-4 w-96 max-w-full rounded bg-muted" />
      </div>
      <div className="h-80 rounded-xl border bg-card" />
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="h-48 rounded-xl border bg-card" />
        <div className="h-48 rounded-xl border bg-card" />
      </div>
      <span className="sr-only">Loading query insights</span>
    </div>
  );
}

function DatabaseQueryInsightsContent({
  databaseId,
  instanceId,
}: {
  databaseId: string;
  instanceId: string;
}) {
  const databaseName = buildDatabaseName(instanceId, databaseId);

  const queryInsightsQuery = useGetDatabaseQueryInsightsQuery(
    { name: databaseName },
    {
      enabled: Boolean(databaseId && instanceId),
      refetchOnWindowFocus: false,
    }
  );

  const insights = queryInsightsQuery.data?.queryInsights;

  const partialErrors = getQueryInsightPartialErrors(
    queryInsightsQuery.data?.partialErrors ?? []
  );

  const handleRetryQueryInsights = () => queryInsightsQuery.refetch();
  let drawerContent: ReactNode;

  if (insights) {
    drawerContent = (
      <div className="grid gap-4">
        {queryInsightsQuery.error ? (
          <DatabaseQueryInsightsError
            error={queryInsightsQuery.error}
            onRetry={handleRetryQueryInsights}
          />
        ) : null}
        <QueryInsightsContent
          insights={insights}
          key={databaseName}
          onRetry={handleRetryQueryInsights}
          partialErrors={partialErrors}
        />
      </div>
    );
  } else if (queryInsightsQuery.error) {
    drawerContent = (
      <DatabaseQueryInsightsError
        error={queryInsightsQuery.error}
        onRetry={handleRetryQueryInsights}
      />
    );
  } else {
    drawerContent = <DatabaseInsightsLoadingState />;
  }

  return drawerContent;
}

export { DatabaseQueryInsightsContent };
