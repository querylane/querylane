import { Link } from "@tanstack/react-router";
import {
  CircleExclamationPoint,
  CircleOff,
  Database as DatabaseIcon,
  FolderTree,
  Gauge,
} from "lucide-react";
import { useState } from "react";
import { AppInlineError } from "@/components/app-error-view";
import { ResourcePageState } from "@/components/console-pages/console-layout";
import { DatabaseObjectsSection } from "@/components/console-pages/database-objects-section";
import { toTopObjects } from "@/components/console-pages/database-overview-model";
import {
  DatabaseKpiTiles,
  OtherDatabasesCard,
  SlowQueriesCard,
  StorageBySchemaCard,
  TopTablesCard,
} from "@/components/console-pages/database-overview-sections";
import { DatabaseQueryInsightsDrawer } from "@/components/console-pages/database-query-insights-drawer";
import { EmptyState } from "@/components/empty-state";
import { Can, UnavailableNotice } from "@/components/permission-gate";
import { Button } from "@/components/querylane-ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { usePermissions } from "@/hooks/api/console";
import {
  databasesForInstanceQueryInput,
  useGetDatabaseQuery,
  useGetDatabaseQueryInsightsQuery,
  useListAllDatabasesQuery,
} from "@/hooks/api/database";
import { useDatabaseCatalogQuery } from "@/hooks/api/database-catalog";
import {
  extensionsForDatabaseQueryInput,
  useListAllExtensionsQuery,
} from "@/hooks/api/extension";
import {
  quantizedMetricsAnchor,
  useDatabaseMetricsQuery,
} from "@/hooks/api/metrics";
import { buildDatabaseName } from "@/lib/console-resources";
import { createResourceLoader } from "@/lib/resource-loader";
import { normalizeAppUiError } from "@/lib/ui-error";
import { cn } from "@/lib/utils";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import type {
  Database,
  DatabaseQueryInsights,
} from "@/protogen/querylane/console/v1alpha1/database_pb";
import {
  MetricId,
  type MetricSeries,
} from "@/protogen/querylane/console/v1alpha1/metrics_pb";

type DatabaseSection = "overview";
type DatabaseCatalogData = NonNullable<
  ReturnType<typeof useDatabaseCatalogQuery>["data"]
>;

const EXPLORER_ROUTE =
  "/instances/$instanceId/databases/$databaseId/explorer" as const;
const METRICS_RANGE_HOURS = 24;

function DatabaseOverviewHeader({
  database,
  databaseId,
  insightsUnavailable,
  instanceId,
  onViewQueryInsights,
}: {
  database: Database;
  databaseId: string;
  insightsUnavailable: boolean;
  instanceId: string;
  onViewQueryInsights: () => void;
}) {
  // Counts and sizes live in the cards below; the subtitle only carries
  // properties no card repeats.
  const insightsDenied = usePermissions().unavailableReason(
    Permission.INSIGHTS_READ,
    "Viewing query insights"
  );
  const insightsButton = (
    <Button
      disabled={insightsUnavailable || insightsDenied !== undefined}
      focusableWhenDisabled={true}
      onClick={onViewQueryInsights}
      presentation="icon-label"
      size="sm"
      type="button"
      variant="outline"
    >
      <Gauge aria-hidden="true" className="size-4" />
      Insights
    </Button>
  );

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
      <div className="flex max-w-full min-w-0 items-center gap-3 [overflow-wrap:anywhere]">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
          <DatabaseIcon aria-hidden="true" className="size-5 text-foreground" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="min-w-0 font-mono text-xl font-semibold tracking-tight [overflow-wrap:anywhere] wrap-break-word text-foreground">
              {database.displayName}
            </h1>
            {database.isSystemDatabase ? (
              <Badge variant="secondary">system</Badge>
            ) : null}
          </div>
          <p className="flex flex-wrap items-center gap-x-1.5 text-(length:--text-caption) text-muted-foreground">
            <span>
              Owned by{" "}
              <span className="font-mono text-foreground">
                {database.owner || "—"}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-foreground">
              {database.characterSet || "—"}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-foreground">
              {database.collation || "—"}
            </span>
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {insightsDenied !== undefined || insightsUnavailable ? (
          <Tooltip>
            <TooltipTrigger render={insightsButton} />
            <TooltipContent>
              {insightsDenied ??
                "Insights are unavailable because PostgreSQL query and table statistics cannot be queried. Install pg_stat_statements or grant statistics access, then refresh."}
            </TooltipContent>
          </Tooltip>
        ) : (
          insightsButton
        )}
        <Link
          className={cn(buttonVariants({ size: "sm" }), "gap-2")}
          params={{ databaseId, instanceId }}
          to={EXPLORER_ROUTE}
        >
          <FolderTree aria-hidden="true" className="size-4" />
          Data explorer
        </Link>
      </div>
    </div>
  );
}

function CatalogErrorNotice({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => Promise<unknown>;
}) {
  return (
    <AppInlineError
      error={normalizeAppUiError(error, {
        action: "load_database_catalog",
        area: "console.database.catalog",
        endpoint: "DatabaseCatalog",
        source: "query",
        surface: "inline",
      })}
      onRetry={onRetry}
    />
  );
}

function CatalogCoverageNotice({
  catalog,
}: {
  catalog: ReturnType<typeof useDatabaseCatalogQuery>["data"];
}) {
  if (!catalogIsPartial(catalog)) {
    return null;
  }

  const objectUnit = catalog.objects.length === 1 ? "object" : "objects";
  const schemaUnit = catalog.schemas.length === 1 ? "schema" : "schemas";
  return (
    <Alert aria-label="Some catalog data is not shown" role="status">
      <CircleExclamationPoint aria-hidden="true" />
      <AlertTitle>Some catalog data is not shown</AlertTitle>
      <AlertDescription>
        Showing a bounded sample of {catalog.objects.length.toLocaleString()}{" "}
        {objectUnit} across {catalog.schemas.length.toLocaleString()}{" "}
        {schemaUnit}. Counts, sizes, and rankings are lower bounds.
      </AlertDescription>
    </Alert>
  );
}

function catalogIsPartial(
  catalog: ReturnType<typeof useDatabaseCatalogQuery>["data"]
): catalog is DatabaseCatalogData {
  return Boolean(catalog?.coverage.isPartial);
}

function catalogObjectsArePartial(
  catalog: ReturnType<typeof useDatabaseCatalogQuery>["data"]
): boolean {
  return Boolean(catalog?.coverage.objectsPartial);
}

function seriesFor(
  series: MetricSeries[] | undefined,
  metric: MetricId
): MetricSeries | undefined {
  return series?.find((candidate) => candidate.metric === metric);
}

/**
 * The overview grid: three KPI tiles, the storage-by-schema hero beside the
 * largest tables, then query performance beside the instance's other
 * databases. Every card owns one fact; nothing repeats.
 */
function DatabaseOverviewGrid({
  catalog,
  catalogPending,
  currentDatabaseId,
  databases,
  databasesPending,
  insights,
  insightsPending,
  metricSeries,
  onOpenInsights,
  params,
}: {
  catalog: DatabaseCatalogData | undefined;
  catalogPending: boolean;
  currentDatabaseId: string;
  databases: Database[];
  databasesPending: boolean;
  insights: DatabaseQueryInsights | undefined;
  insightsPending: boolean;
  metricSeries: MetricSeries[] | undefined;
  onOpenInsights: () => void;
  params: { databaseId: string; instanceId: string };
}) {
  const { unavailableReason } = usePermissions();
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
      <DatabaseKpiTiles
        catalog={catalog}
        deadTuplesSeries={seriesFor(
          metricSeries,
          MetricId.DATABASE_DEAD_TUPLES
        )}
        isPending={catalogPending}
        liveTuplesSeries={seriesFor(
          metricSeries,
          MetricId.DATABASE_LIVE_TUPLES
        )}
      />
      {/* Two independent stacks, so a tall hero never leaves a hole beside it. */}
      <div className="flex min-w-0 flex-col gap-3 md:col-span-12 xl:col-span-8">
        <StorageBySchemaCard
          catalog={catalog}
          isPending={catalogPending}
          params={params}
          sizeSeries={seriesFor(metricSeries, MetricId.DATABASE_SIZE_BYTES)}
        />
        <Can
          fallback={
            <UnavailableNotice
              reason={
                unavailableReason(
                  Permission.INSIGHTS_READ,
                  "Viewing query insights"
                ) ?? ""
              }
              title="Slow queries"
            />
          }
          permission={Permission.INSIGHTS_READ}
        >
          <SlowQueriesCard
            insights={insights}
            isPending={insightsPending}
            onOpenInsights={onOpenInsights}
          />
        </Can>
      </div>
      <div className="flex min-w-0 flex-col gap-3 md:col-span-12 xl:col-span-4">
        <TopTablesCard
          isPending={catalogPending}
          objects={toTopObjects(catalog)}
          params={params}
          partial={catalogObjectsArePartial(catalog)}
        />
        <OtherDatabasesCard
          currentDatabaseId={currentDatabaseId}
          databases={databases}
          instanceId={params.instanceId}
          isPending={databasesPending}
        />
      </div>
    </div>
  );
}

function hasUnavailableInsights(insights: DatabaseQueryInsights | undefined) {
  return Boolean(
    insights && !insights.queryStatsAvailable && !insights.tableStatsAvailable
  );
}

function BackendDatabasePage({
  databaseId,
  instanceId,
}: {
  databaseId: string;
  instanceId: string;
  section: DatabaseSection;
}) {
  const databaseName = buildDatabaseName(instanceId, databaseId);
  const [queryInsightsDatabaseName, setQueryInsightsDatabaseName] = useState<
    string | null
  >(null);
  // The sparklines cover a trailing 24h window anchored at page load;
  // mirroring the instance page, an explicit catalog retry advances the
  // window so recovered charts show the newest data.
  const [metricsAnchorMs, setMetricsAnchorMs] = useState(
    quantizedMetricsAnchor
  );
  const { can } = usePermissions();
  const queryInsightsOpen = queryInsightsDatabaseName === databaseName;
  const enabled = Boolean(instanceId && databaseId);
  const databaseQuery = useGetDatabaseQuery(
    { name: databaseName },
    { enabled, refetchOnWindowFocus: false }
  );
  const catalogQuery = useDatabaseCatalogQuery({ databaseId, instanceId });
  const insightsQuery = useGetDatabaseQueryInsightsQuery(
    { name: databaseName },
    {
      enabled: enabled && can(Permission.INSIGHTS_READ),
      refetchOnWindowFocus: false,
    }
  );
  const extensionsQuery = useListAllExtensionsQuery(
    extensionsForDatabaseQueryInput({ databaseId, instanceId }),
    {
      enabled: enabled && can(Permission.EXTENSIONS_READ),
      refetchOnWindowFocus: false,
    }
  );
  const databasesQuery = useListAllDatabasesQuery(
    databasesForInstanceQueryInput(instanceId),
    { enabled, refetchOnWindowFocus: false }
  );
  const metricsQuery = useDatabaseMetricsQuery({
    anchorMs: metricsAnchorMs,
    databaseId,
    instanceId,
    options: {
      enabled: enabled && can(Permission.METRICS_READ),
      refetchOnWindowFocus: false,
    },
    rangeHours: METRICS_RANGE_HOURS,
  });
  const loader = createResourceLoader(databaseQuery, "console.database");
  const database = databaseQuery.data?.database;
  const catalog = catalogQuery.data;
  const catalogPending = catalogQuery.isPending;
  const insights = insightsQuery.data?.queryInsights;
  const insightsUnavailable = hasUnavailableInsights(insights);
  const insightsPending = insightsQuery.isPending;
  const extensions = extensionsQuery.data?.extensions ?? [];
  const metricSeries = metricsQuery.data?.series;
  const params = { databaseId, instanceId };
  const openQueryInsights = () => {
    setQueryInsightsDatabaseName(databaseName);
  };
  const handleCatalogRetry = () => {
    setMetricsAnchorMs(quantizedMetricsAnchor());
    return catalogQuery.refetch();
  };

  return (
    <ResourcePageState
      {...loader.pageStateProps}
      notFoundState={<DatabaseNotFoundState />}
      title="Loading database"
    >
      {database ? (
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-3">
          <DatabaseOverviewHeader
            database={database}
            databaseId={databaseId}
            insightsUnavailable={insightsUnavailable}
            instanceId={instanceId}
            onViewQueryInsights={openQueryInsights}
          />
          <CatalogCoverageNotice catalog={catalog} />
          {catalogQuery.error ? (
            <CatalogErrorNotice
              error={catalogQuery.error}
              onRetry={handleCatalogRetry}
            />
          ) : null}
          <DatabaseOverviewGrid
            catalog={catalog}
            catalogPending={catalogPending}
            currentDatabaseId={databaseId}
            databases={databasesQuery.data?.databases ?? []}
            databasesPending={databasesQuery.isPending}
            insights={insights}
            insightsPending={insightsPending}
            metricSeries={metricSeries}
            onOpenInsights={openQueryInsights}
            params={params}
          />
          <DatabaseObjectsSection
            databaseId={databaseId}
            extensions={extensions}
            extensionsPending={
              can(Permission.EXTENSIONS_READ) && extensionsQuery.isPending
            }
            instanceId={instanceId}
          />
          <Can permission={Permission.INSIGHTS_READ}>
            <DatabaseQueryInsightsDrawer
              databaseId={databaseId}
              instanceId={instanceId}
              onOpenChange={(open) => {
                if (!open) {
                  setQueryInsightsDatabaseName(null);
                }
              }}
              open={queryInsightsOpen}
            />
          </Can>
        </div>
      ) : null}
    </ResourcePageState>
  );
}

function DatabaseNotFoundState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="w-full max-w-lg">
        <EmptyState
          description="This database is no longer available from the backend. Select another database from the header or return to the instance overview."
          icon={CircleOff}
          title="Database not found"
        />
      </div>
    </div>
  );
}

export { BackendDatabasePage };
