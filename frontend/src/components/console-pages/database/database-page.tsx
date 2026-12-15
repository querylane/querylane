import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import {
  CircleExclamationPoint,
  CircleOff,
  Database as DatabaseIcon,
  FolderTree,
  Gauge,
} from "lucide-react";
import { useState } from "react";
import { Can, UnavailableNotice } from "@/components/access/permission-gate";
import { DatabaseObjectsSection } from "@/components/console-pages/database/objects/database-objects-section";
import { toTopObjects } from "@/components/console-pages/database/overview/database-overview-model";
import { DatabaseKpiTiles } from "@/components/console-pages/database/overview/database-overview-sections";
import { OtherDatabasesCard } from "@/components/console-pages/database/overview/other-databases";
import { SlowQueriesCard } from "@/components/console-pages/database/overview/slow-queries";
import { StorageBySchemaCard } from "@/components/console-pages/database/overview/storage-by-schema";
import { TopTablesCard } from "@/components/console-pages/database/overview/top-tables";
import { DatabaseQueryInsightsDrawer } from "@/components/console-pages/database/query-insights/database-query-insights-drawer";
import { ResourcePageState } from "@/components/console-pages/layout/console-layout";
import { EmptyState } from "@/components/section-feedback/empty-state";
import { AppInlineError } from "@/components/shell/errors/error-view";
import { buttonVariants } from "@/components/ui/buttons/variants";
import { Badge } from "@/components/ui/content/badge";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import { Button } from "@/components/ui/querylane/buttons/button";
import { usePermissions } from "@/hooks/api/console";
import { useDatabaseCatalogQuery } from "@/hooks/api/database/catalog/overview";
import { useGetDatabaseQuery } from "@/hooks/api/database/detail";
import { useGetDatabaseQueryInsightsQuery } from "@/hooks/api/database/insights";
import {
  databasesForInstanceQueryInput,
  useListAllDatabasesQuery,
} from "@/hooks/api/database/list";
import {
  quantizedMetricsAnchor,
  useDatabaseMetricsQuery,
} from "@/hooks/api/metrics";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { createResourceLoader } from "@/lib/resources/loader";
import { buildDatabaseName } from "@/lib/resources/names";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import type {
  Database,
  DatabaseQueryInsights,
} from "@/protogen/querylane/console/v1alpha1/database_pb";
import type { MetricSeries } from "@/protogen/querylane/console/v1alpha1/metrics_pb";
import { MetricId } from "@/protogen/querylane/console/v1alpha1/metrics_pb";

type DatabaseSection = "overview";

type DatabaseCatalogData = NonNullable<
  ReturnType<typeof useDatabaseCatalogQuery>["data"]
>;

const EXPLORER_ROUTE =
  "/instances/$instanceId/databases/$databaseId/explorer" as const;

const METRICS_RANGE_HOURS = 24;

const DatabaseOverviewHeader = ({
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
}) => {
  const { can, unavailableReason } = usePermissions();

  const insightsDenied = unavailableReason(
    Permission.INSIGHTS_READ,
    "Viewing query insights"
  );

  const insightsButton = (
    <Button
      disabled={insightsUnavailable || !can(Permission.INSIGHTS_READ)}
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
};

const CatalogErrorNotice = ({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => Promise<unknown>;
}) => (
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

const CatalogCoverageNotice = ({
  catalog,
}: {
  catalog: ReturnType<typeof useDatabaseCatalogQuery>["data"];
}) => {
  if (!catalogIsPartial(catalog)) {
    return null;
  }

  const objectUnit = catalog.objects.length === 1 ? "object" : "objects";
  const schemaUnit = catalog.schemas.length === 1 ? "schema" : "schemas";

  const title = "Some catalog data is not shown";
  const description = `Showing a bounded sample of ${catalog.objects.length.toLocaleString()} ${objectUnit} across ${catalog.schemas.length.toLocaleString()} ${schemaUnit}. Counts, sizes, and rankings are lower bounds.`;

  return (
    <Alert role="presentation">
      <CircleExclamationPoint aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <output aria-label={title}>{description}</output>
      </AlertDescription>
    </Alert>
  );
};

const catalogIsPartial = (
  catalog: ReturnType<typeof useDatabaseCatalogQuery>["data"]
): catalog is DatabaseCatalogData => Boolean(catalog?.coverage.isPartial);

const catalogObjectsArePartial = (
  catalog: ReturnType<typeof useDatabaseCatalogQuery>["data"]
) => Boolean(catalog?.coverage.objectsPartial);

const seriesFor = (series: MetricSeries[] | undefined, metric: MetricId) =>
  series?.find((candidate) => candidate.metric === metric);

const DatabaseOverviewGrid = ({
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
}) => {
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
        metricsDenied={unavailableReason(
          Permission.METRICS_READ,
          "Viewing metrics"
        )}
      />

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
                ) ?? "Query insights access could not be verified."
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
};

const hasUnavailableInsights = (insights: DatabaseQueryInsights | undefined) =>
  Boolean(
    insights && !insights.queryStatsAvailable && !insights.tableStatsAvailable
  );

const BackendDatabasePage = ({
  databaseId,
  instanceId,
}: {
  databaseId: string;
  instanceId: string;
  section: DatabaseSection;
}) => {
  const databaseName = buildDatabaseName(instanceId, databaseId);

  const [queryInsightsDatabaseName, setQueryInsightsDatabaseName] = useState<
    string | null
  >(null);

  const [metricsAnchorMs, setMetricsAnchorMs] = useState(
    quantizedMetricsAnchor
  );

  const { can } = usePermissions();
  const queryInsightsOpen = queryInsightsDatabaseName === databaseName;
  const enabled = Boolean(instanceId && databaseId);
  const insightsEnabled = enabled && can(Permission.INSIGHTS_READ);
  const metricsEnabled = enabled && can(Permission.METRICS_READ);

  const databaseQuery = useGetDatabaseQuery(
    { name: databaseName },
    { enabled, refetchOnWindowFocus: false }
  );

  const catalogQuery = useDatabaseCatalogQuery({ databaseId, instanceId });

  const insightsQuery = useGetDatabaseQueryInsightsQuery(
    { name: databaseName },
    {
      enabled: insightsEnabled,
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
      enabled: metricsEnabled,
      refetchOnWindowFocus: false,
    },
    rangeHours: METRICS_RANGE_HOURS,
  });

  const loader = createResourceLoader(databaseQuery, "console.database");
  const database = databaseQuery.data?.database;
  const catalog = catalogQuery.data;
  const catalogPending = catalogQuery.isPending;

  const insights = insightsEnabled
    ? insightsQuery.data?.queryInsights
    : undefined;

  const insightsUnavailable = hasUnavailableInsights(insights);
  const insightsPending = insightsEnabled && insightsQuery.isPending;
  const metricSeries = metricsEnabled ? metricsQuery.data?.series : undefined;
  const params = { databaseId, instanceId };

  const openQueryInsights = () => {
    setQueryInsightsDatabaseName(databaseName);
  };

  const handleCatalogRetry = async () => {
    setMetricsAnchorMs(quantizedMetricsAnchor());

    return await catalogQuery.refetch();
  };

  const handleQueryInsightsOpenChange = (open: boolean) => {
    if (!open) {
      setQueryInsightsDatabaseName(null);
    }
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
          <DatabaseObjectsSection {...params} />
          <Can permission={Permission.INSIGHTS_READ}>
            <DatabaseQueryInsightsDrawer
              databaseId={databaseId}
              instanceId={instanceId}
              onOpenChange={handleQueryInsightsOpenChange}
              open={queryInsightsOpen}
            />
          </Can>
        </div>
      ) : null}
    </ResourcePageState>
  );
};

const DatabaseNotFoundState = () => (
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

export { BackendDatabasePage };
