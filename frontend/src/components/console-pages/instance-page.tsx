import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "@ui-sdk/react/toast";
import {
  ChevronRight,
  Database,
  HardDrive,
  RefreshCw,
  Server,
  TriangleExclamationPoint,
} from "lucide-react";
import {
  type Dispatch,
  Fragment,
  lazy,
  type SetStateAction,
  Suspense,
  useEffect,
  useState,
} from "react";
import { AppInlineError } from "@/components/app-error-view";
import { AsyncSectionState } from "@/components/async-section-state";
import { ConfigManagedNotice } from "@/components/config-managed-notice";
import {
  CopyableHost,
  InstanceNotFoundState,
  ResourcePageState,
  SummaryCountValue,
} from "@/components/console-pages/console-layout";
import { DatabaseEncodingValue } from "@/components/console-pages/database-encoding-value";
import { InstanceActivityPage } from "@/components/console-pages/instance-activity-page";
import type { InstanceRecord } from "@/components/console-pages/instance-config-model";
import { InstanceConnectionsCard } from "@/components/console-pages/instance-connections-card";
import { InstanceDangerZoneSection } from "@/components/console-pages/instance-danger-zone-section";
import {
  filterDatabasesByFacets,
  presentDatabaseEncodingOptions,
  presentDatabaseKindOptions,
  presentDatabaseOwnerOptions,
} from "@/components/console-pages/instance-database-filters";
import { InstanceDeleteDialog } from "@/components/console-pages/instance-delete-dialog";
import { InstanceHealthSection } from "@/components/console-pages/instance-health-section";
import { InstanceMetricsPanel } from "@/components/console-pages/instance-metrics-panel";
import { DeltaChip, KpiTile } from "@/components/console-pages/overview-kit";
import { StatCell, StatStrip } from "@/components/console-pages/stat-strip";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/querylane-ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { DataTable, SortableHeader } from "@/components/ui/data-table";
import { DataTableFilterToolbar } from "@/components/ui/data-table-filter-toolbar";
import type { DataTableFilterFacet } from "@/components/ui/data-table-filter-toolbar-types";
import type { DataTableColumnDef } from "@/components/ui/data-table-model";
import { StatusIndicator } from "@/components/ui/status-indicator";
import {
  useIsConfigManagedInstances,
  usePermissions,
} from "@/hooks/api/console";
import {
  extensionsForDatabaseQueryInput,
  useListAllExtensionsQuery,
} from "@/hooks/api/extension";
import {
  useCheckInstanceActivityQuery,
  useCheckInstanceHealthQuery,
  useDeleteInstanceMutation,
  useGetInstanceOverviewQuery,
  useGetInstanceQuery,
  useUpdateInstanceMutation,
} from "@/hooks/api/instance";
import {
  quantizedMetricsAnchor,
  useInstanceMetricsQuery,
  useInstancePreviousMetricsQuery,
} from "@/hooks/api/metrics";
import { useInlineMutationOptions } from "@/hooks/use-inline-mutation-options";
import { useMinimumSpin } from "@/hooks/use-minimum-spin";
import { observeTask } from "@/lib/background-task";
import type { DbConnectionStatus } from "@/lib/console-resources";
import {
  buildInstanceName,
  formatBytes,
  formatUptime,
} from "@/lib/console-resources";
import { useDb } from "@/lib/db-context-state";
import { createInstanceConnectionUiError } from "@/lib/instance-connection-error";
import {
  getMetricPartialErrors,
  type MetricPartialErrors,
} from "@/lib/instance-health";
import {
  DEFAULT_METRIC_RANGE,
  formatTrend,
  type MetricRange,
  metricRangeByHours,
  seriesByMetric,
  sparklineValues,
} from "@/lib/metrics";
import { handleNavigationResult } from "@/lib/navigation-errors";
import { parsePostgresPlatform } from "@/lib/postgres-platform";
import { formatReplicationRole } from "@/lib/protobuf-enums";
import { handleQueryActionError } from "@/lib/query-action-errors";
import { createResourceLoader } from "@/lib/resource-loader";
import { handleAsyncAction } from "@/lib/ui-action";
import { normalizeAppUiError } from "@/lib/ui-error";
import {
  type UrlTableSearchRoute,
  useUrlTableSearch,
} from "@/lib/url-search-state";
import { isNonEmptyString } from "@/lib/value-guards";
import type { Status } from "@/protogen/google/rpc/status_pb";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import type {
  ConnectionActivityHealth,
  Instance,
  InstanceHealth,
  InstanceOverview,
  LockStatistics,
  ServerInfo,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import {
  Instance_CredentialState,
  ServerInfo_ReplicationRole,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import {
  MetricId,
  type QueryMetricsResponse,
} from "@/protogen/querylane/console/v1alpha1/metrics_pb";

type InstanceSection = "activity" | "configuration" | "overview";

const InstanceConfigurationSection = lazy(async () => {
  const module = await import(
    "@/components/console-pages/instance-configuration-section"
  );
  return { default: module.InstanceConfigurationSection };
});

interface OverviewLiveData {
  activity: ConnectionActivityHealth | undefined;
  activityPartialErrors: Status[] | undefined;
  activityPending: boolean;
  activityRefreshing: boolean;
  activityUpdatedAt: number;
  /** The server's max_connections, drawn as a threshold on the chart. */
  connectionsMax: number | undefined;
  handleRangeChange: (rangeHours: number) => void;
  health: InstanceHealth | undefined;
  healthPartialErrors: Status[] | undefined;
  healthPending: boolean;
  lockStatistics: LockStatistics | undefined;
  metricsError: boolean;
  metricsPending: boolean;
  metricsRange: MetricRange;
  /** True while a range switch is showing the previous window's data. */
  metricsRefreshing: boolean;
  metricsResponse: QueryMetricsResponse | undefined;
  /** The window before metricsResponse's, for the comparison overlay. */
  previousMetricsResponse: QueryMetricsResponse | undefined;
}
type DatabaseRow = ReturnType<typeof useDb>["databases"][number];
const TIME_FORMATTER = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
});

const LAST_INSTANCE_DELETE_DISABLED_REASON =
  "Querylane needs at least one registered instance. Add another instance before deleting this one.";
const EMPTY_INSTANCE_CATALOG_DELETE_DISABLED_REASON =
  "No registered instances were found. Refresh the instance list before deleting.";

function getInstanceDeleteDisabledReason({
  credentialsUnreadable,
  instanceCatalogHasError,
  instanceCatalogHasData,
  instanceCatalogHasResolved,
  instanceCount,
}: {
  credentialsUnreadable: boolean;
  instanceCatalogHasError: boolean;
  instanceCatalogHasData: boolean;
  instanceCatalogHasResolved: boolean;
  instanceCount: number;
}) {
  if (instanceCatalogHasError) {
    return "Could not verify registered instances. Refresh data before deleting.";
  }

  if (!(instanceCatalogHasData || instanceCatalogHasResolved)) {
    return "Checking registered instances before delete.";
  }

  if (credentialsUnreadable) {
    return null;
  }

  if (instanceCount === 0) {
    return EMPTY_INSTANCE_CATALOG_DELETE_DISABLED_REASON;
  }

  if (instanceCount <= 1) {
    return LAST_INSTANCE_DELETE_DISABLED_REASON;
  }

  return null;
}

function getInstanceDeleteDestination({
  credentialsUnreadable,
  deleteDisabledReason,
  instanceCount,
}: {
  credentialsUnreadable: boolean;
  deleteDisabledReason: string | null;
  instanceCount: number;
}): "/" | "/new-instance" {
  if (
    !credentialsUnreadable ||
    isNonEmptyString(deleteDisabledReason) ||
    instanceCount > 1
  ) {
    return "/";
  }

  return "/new-instance";
}

function runDeleteNavigationFollowUp(promise: Promise<unknown>) {
  handleNavigationResult(promise, {
    area: "console.instance.delete.navigate-home",
  });
}

const PERCENT_MULTIPLIER = 100;

function getLastRefreshedLabel(lastRefreshedAt: number): string | null {
  return lastRefreshedAt > 0
    ? `Last refreshed ${TIME_FORMATTER.format(new Date(lastRefreshedAt))}`
    : null;
}

function getConnectionPct(
  overview: InstanceOverview | undefined
): number | undefined {
  if (!(overview?.connections && overview.connections.maxConnections > 0)) {
    return undefined;
  }

  return (
    (overview.connections.totalConnections /
      overview.connections.maxConnections) *
    PERCENT_MULTIPLIER
  );
}

function getVisiblePartialErrors(
  isConnected: boolean,
  partialErrors: Status[] | undefined
): Status[] {
  if (!isConnected) {
    return [];
  }

  return partialErrors ?? [];
}

function getMetricNotice(
  partialErrors: MetricPartialErrors,
  metric: keyof MetricPartialErrors
) {
  const partialError = partialErrors[metric];
  if (!partialError) {
    return null;
  }

  return partialError.message || "Metric unavailable";
}

interface InstancePageHeaderDatabasesState {
  count: number;
  error?: unknown;
  isPending: boolean;
  isUnavailable: boolean;
}

function connectionsCaption(
  overview: InstanceOverview | undefined
): string | undefined {
  if (!overview?.connections) {
    return undefined;
  }
  const pct = getConnectionPct(overview);
  const max = `of ${overview.connections.maxConnections.toLocaleString()} max`;
  return pct === undefined ? max : `${max} · ${Math.round(pct)}%`;
}

function CoreInstanceStatsBar({
  databasesState,
  metricPartialErrors,
  metricsResponse,
  overview,
}: {
  databasesState: InstancePageHeaderDatabasesState;
  metricPartialErrors: MetricPartialErrors;
  metricsResponse?: QueryMetricsResponse | undefined;
  overview?: InstanceOverview | undefined;
}) {
  const metricSeries = seriesByMetric(metricsResponse);
  return (
    <StatStrip>
      <StatCell
        label="Connections"
        notice={getMetricNotice(metricPartialErrors, "connections")}
        sparklineValues={sparklineValues(
          metricSeries.get(MetricId.CONNECTIONS_TOTAL)
        )}
        sub={connectionsCaption(overview)}
        value={
          overview?.connections ? overview.connections.totalConnections : "—"
        }
      />
      <StatCell
        label="Cache hit ratio"
        notice={getMetricNotice(metricPartialErrors, "cache")}
        sparklineValues={sparklineValues(
          metricSeries.get(MetricId.CACHE_HIT_RATIO)
        )}
        sub="buffer cache, all databases"
        value={
          overview?.cache
            ? `${Math.round(overview.cache.hitRatio * PERCENT_MULTIPLIER)}%`
            : "—"
        }
      />
      <StatCell
        label="Storage"
        notice={getMetricNotice(metricPartialErrors, "storage")}
        sparklineValues={sparklineValues(
          metricSeries.get(MetricId.STORAGE_TOTAL_BYTES)
        )}
        sub="across all databases"
        value={
          overview?.storage ? formatBytes(overview.storage.totalSizeBytes) : "—"
        }
      />
      <StatCell
        label="Databases"
        sub="on this instance"
        value={
          <SummaryCountValue
            count={databasesState.count}
            error={databasesState.error}
            isPending={databasesState.isPending}
            isUnavailable={databasesState.isUnavailable}
          />
        }
      />
    </StatStrip>
  );
}

function ReplicationRoleBadge({
  serverInfo,
}: {
  serverInfo: ServerInfo | undefined;
}) {
  const role = serverInfo?.replicationRole;
  if (role === undefined || role === ServerInfo_ReplicationRole.UNSPECIFIED) {
    return null;
  }
  return (
    <Badge presentation="status" variant="default">
      {formatReplicationRole(role)}
    </Badge>
  );
}

function InstanceConnectionStatusBadge({
  connectionStatus,
  dependencyUnavailable,
}: {
  connectionStatus: DbConnectionStatus;
  dependencyUnavailable: boolean;
}) {
  if (dependencyUnavailable) {
    return (
      <Badge presentation="status" variant="destructive">
        Status unavailable
      </Badge>
    );
  }

  if (connectionStatus === "error") {
    return (
      <Badge presentation="status" variant="destructive">
        Connection failed
      </Badge>
    );
  }

  return (
    <Badge presentation="status" variant="outline">
      <StatusIndicator showLabel={true} status={connectionStatus} />
    </Badge>
  );
}

/**
 * The single home for server identity facts: endpoint, version, uptime,
 * platform and extension count. Nothing below repeats them.
 */
/** The endpoint as a copyable mono chip at the end of the meta line. */
function InstanceHostChip({ instance }: { instance: InstanceRecord }) {
  const { config } = instance;
  if (!(config && isNonEmptyString(config.host))) {
    return null;
  }
  return (
    <span className="ml-1.5 inline-flex min-w-0 items-center rounded-md bg-muted py-px pl-2 font-mono text-xs text-foreground">
      <CopyableHost host={config.host} port={config.port} />
    </span>
  );
}

function InstanceMetaLine({
  extensionsInstalledCount,
  instance,
  serverInfo,
}: {
  extensionsInstalledCount: number | undefined;
  instance: InstanceRecord;
  serverInfo?: ServerInfo | undefined;
}) {
  const platform = serverInfo
    ? parsePostgresPlatform(serverInfo.version)
    : null;
  const uptime = serverInfo?.startedAt
    ? formatUptime(serverInfo.startedAt)
    : "—";
  const facts: { key: string; node: React.ReactNode }[] = [];
  if (isNonEmptyString(serverInfo?.versionShort)) {
    facts.push({
      key: "version",
      node: (
        <span>
          PostgreSQL{" "}
          <span className="text-foreground tabular-nums">
            {serverInfo.versionShort}
          </span>
        </span>
      ),
    });
  }
  if (uptime !== "—") {
    facts.push({
      key: "uptime",
      node: (
        <span>
          up <span className="text-foreground tabular-nums">{uptime}</span>
        </span>
      ),
    });
  }
  if (platform) {
    facts.push({
      key: "platform",
      node: (
        <span className="text-foreground">
          {platform.arch} / {platform.os}
        </span>
      ),
    });
  }
  if (extensionsInstalledCount !== undefined) {
    facts.push({
      key: "extensions",
      node: (
        <span>
          <span className="text-foreground tabular-nums">
            {extensionsInstalledCount}
          </span>{" "}
          {extensionsInstalledCount === 1 ? "extension" : "extensions"}
        </span>
      ),
    });
  }
  if (facts.length === 0 && !isNonEmptyString(instance.config?.host)) {
    return null;
  }
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-(length:--text-caption) text-muted-foreground">
      {facts.map((fact, index) => (
        <Fragment key={fact.key}>
          {index > 0 ? <span aria-hidden="true">·</span> : null}
          {fact.node}
        </Fragment>
      ))}
      <InstanceHostChip instance={instance} />
    </div>
  );
}

function InstancePageHeader({
  connectionStatus,
  databasesState,
  dependencyError,
  extensionsInstalledCount,
  instance,
  instanceId,
  isConfigManaged,
  isRefreshing,
  lastRefreshedAt,
  metricsResponse,
  onRefresh,
  overview,
  partialErrors,
  serverInfo,
  showStats,
}: {
  connectionStatus: DbConnectionStatus;
  databasesState: InstancePageHeaderDatabasesState;
  dependencyError: unknown;
  extensionsInstalledCount: number | undefined;
  instance: InstanceRecord;
  instanceId: string;
  isConfigManaged: boolean;
  isRefreshing: boolean;
  lastRefreshedAt: number;
  metricsResponse?: QueryMetricsResponse | undefined;
  onRefresh: () => void;
  overview?: InstanceOverview | undefined;
  partialErrors: Status[];
  serverInfo?: ServerInfo | undefined;
  showStats: boolean;
}) {
  const isSpinning = useMinimumSpin(isRefreshing);
  const lastRefreshedLabel = getLastRefreshedLabel(lastRefreshedAt);
  const metricPartialErrors = getMetricPartialErrors(partialErrors);
  const serverInfoNotice = getMetricNotice(metricPartialErrors, "server_info");
  const connectionError = instance.connectionError.trim();
  const connectionUiError = connectionError
    ? createInstanceConnectionUiError(connectionError)
    : null;
  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex max-w-full min-w-0 flex-1 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
              <Server aria-hidden="true" className="size-5 text-foreground" />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h1 className="min-w-0 text-xl font-semibold tracking-tight text-balance [overflow-wrap:anywhere] text-foreground">
                  {instance.displayName}
                </h1>
                <ReplicationRoleBadge serverInfo={serverInfo} />
                <InstanceConnectionStatusBadge
                  connectionStatus={connectionStatus}
                  dependencyUnavailable={Boolean(dependencyError)}
                />
              </div>
              <InstanceMetaLine
                extensionsInstalledCount={
                  connectionStatus === "connected"
                    ? extensionsInstalledCount
                    : undefined
                }
                instance={instance}
                serverInfo={serverInfo}
              />
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
            {isNonEmptyString(lastRefreshedLabel) ? (
              <span className="hidden sm:inline">{lastRefreshedLabel}</span>
            ) : null}
            <Button
              aria-label="Refresh data"
              disabled={isRefreshing}
              onClick={onRefresh}
              size="icon-xs"
              variant="ghost"
            >
              <RefreshCw
                aria-hidden="true"
                className={
                  isSpinning
                    ? "size-3.5 animate-spin motion-reduce:animate-none"
                    : "size-3.5"
                }
              />
            </Button>
          </div>
        </div>
        {isNonEmptyString(serverInfoNotice) ? (
          <Alert>
            <TriangleExclamationPoint aria-hidden="true" />
            <AlertTitle>Server info unavailable</AlertTitle>
            <AlertDescription>
              Querylane is connected, but couldn’t load live server details:{" "}
              {serverInfoNotice}
            </AlertDescription>
          </Alert>
        ) : null}
        {connectionUiError ? (
          <div className="space-y-2">
            <AppInlineError
              actions={
                isConfigManaged ? null : (
                  <Link
                    className={buttonVariants({
                      size: "sm",
                      variant: "outline",
                    })}
                    params={{ instanceId }}
                    to="/instances/$instanceId/configuration"
                  >
                    Update credentials
                  </Link>
                )
              }
              error={connectionUiError}
            />
            <p className="text-xs text-muted-foreground" role="status">
              Showing the last loaded data until the connection succeeds.
            </p>
          </div>
        ) : null}
      </div>

      {/* The overview renders these numbers in its own cards; other
          sections (configuration) keep the compact strip for context. */}
      {showStats ? (
        <CoreInstanceStatsBar
          databasesState={databasesState}
          metricPartialErrors={metricPartialErrors}
          metricsResponse={metricsResponse}
          overview={overview}
        />
      ) : null}
    </>
  );
}
const databaseColumns: DataTableColumnDef<DatabaseRow>[] = [
  {
    accessorKey: "name",
    cell: ({ row }) => {
      const db = row.original;
      return (
        <div className="flex items-center gap-2">
          <Database
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground/50"
          />
          <span className="font-mono text-sm font-medium">{db.name}</span>
          <ChevronRight
            aria-hidden="true"
            className="ml-0.5 size-3 text-muted-foreground/0 transition-colors group-hover:text-muted-foreground"
          />
        </div>
      );
    },
    header: ({ column }) => (
      <SortableHeader column={column}>Name</SortableHeader>
    ),
    meta: {
      cellClassName: "relative",
      headerClassName: "pl-3",
    },
  },
  {
    accessorKey: "owner",
    cell: ({ row }) => row.original.owner || "—",
    header: ({ column }) => (
      <SortableHeader column={column}>Owner</SortableHeader>
    ),
    meta: {
      cellClassName: "text-sm text-muted-foreground",
    },
  },
  {
    // NUL-join keeps charset primary and collation secondary without creating
    // a visible combined string in the table body.
    accessorFn: (row) => `${row.characterSet}\u0000${row.collation}`,
    cell: ({ row }) => (
      <DatabaseEncodingValue
        characterSet={row.original.characterSet}
        className="max-w-[18rem]"
        collation={row.original.collation}
      />
    ),
    header: ({ column }) => (
      <SortableHeader column={column}>Encoding</SortableHeader>
    ),
    id: "encoding",
    meta: {
      cellClassName: "text-sm",
    },
  },
  {
    accessorFn: (row) => (row.isSystemDatabase ? "system" : "user"),
    cell: ({ row }) =>
      row.original.isSystemDatabase ? (
        <Badge variant="outline">System</Badge>
      ) : (
        <Badge variant="secondary">User</Badge>
      ),
    header: ({ column }) => (
      <SortableHeader column={column}>Kind</SortableHeader>
    ),
    id: "kind",
  },
];

function InstanceDatabasesSectionHeader({ count }: { count: number | null }) {
  return (
    <div className="flex min-h-6 items-center gap-2">
      <Database aria-hidden="true" className="size-4 text-muted-foreground" />
      <h2 className="text-sm font-medium tracking-tight text-foreground">
        Databases
      </h2>
      {count === null ? null : (
        <span className="text-(length:--text-caption) text-muted-foreground tabular-nums">
          {count}
        </span>
      )}
    </div>
  );
}

function InstanceOverviewSection({
  databases,
  isUnavailable = false,
  navigateToDatabase,
  queryState,
  searchRoute,
  unavailableMessage,
}: {
  databases: DatabaseRow[];
  isUnavailable?: boolean | undefined;
  navigateToDatabase: ReturnType<typeof useDb>["navigateToDatabase"];
  queryState: ReturnType<typeof useDb>["queryStates"]["databases"];
  searchRoute: UrlTableSearchRoute;
  unavailableMessage?: string | undefined;
}) {
  const [dbFilter, setDbFilter] = useUrlTableSearch(searchRoute);
  const [kindFilters, setKindFilters] = useState<string[]>([]);
  const [encodingFilters, setEncodingFilters] = useState<string[]>([]);
  const [ownerFilters, setOwnerFilters] = useState<string[]>([]);
  const isUnavailableEmpty = isUnavailable && databases.length === 0;
  const isLoading = !queryState.hasResolved;
  const filteredDatabases = filterDatabasesByFacets({
    databases,
    encodingFilters,
    kindFilters,
    ownerFilters,
  });

  function handleClearAll() {
    handleAsyncAction(() => setDbFilter(""))();
    setEncodingFilters([]);
    setKindFilters([]);
    setOwnerFilters([]);
  }

  const databaseFacetFilters = [
    {
      label: "Kind",
      onChange: setKindFilters,
      options: presentDatabaseKindOptions(databases),
      selected: kindFilters,
    },
    {
      label: "Owner",
      onChange: setOwnerFilters,
      options: presentDatabaseOwnerOptions(databases),
      selected: ownerFilters,
    },
    {
      label: "Encoding",
      onChange: setEncodingFilters,
      options: presentDatabaseEncodingOptions(databases),
      selected: encodingFilters,
    },
  ] satisfies DataTableFilterFacet[];
  let databasesContent: React.ReactNode;
  if (isUnavailableEmpty) {
    databasesContent = (
      <EmptyState
        description={
          unavailableMessage ??
          "Databases are unavailable while this instance is not connected."
        }
        icon={Database}
        title="Databases unavailable"
      />
    );
  } else if (isLoading) {
    databasesContent = (
      <AsyncSectionState
        emptyState={null}
        hasContent={false}
        isPending={true}
        isRefreshing={false}
        loadingMessage="Loading databases…"
        refreshingMessage="Refreshing databases…"
      >
        {null}
      </AsyncSectionState>
    );
  } else {
    databasesContent = (
      <DataTable
        columns={databaseColumns}
        data={filteredDatabases}
        emptyResourceName="databases"
        filterColumn="name"
        filterValue={dbFilter}
        onFilterChange={handleAsyncAction(setDbFilter)}
        onRowClick={(database) => {
          navigateToDatabase(database, {
            overridePage: "database.overview",
          });
        }}
        tableKey="instance-databases"
        toolbarFilters={
          <DataTableFilterToolbar
            dataSlot="instance-database-filter-bar"
            facets={databaseFacetFilters}
            onClearAll={handleClearAll}
            onSearchChange={handleAsyncAction(setDbFilter)}
            searchPlaceholder="Search databases…"
            searchValue={dbFilter}
          />
        }
      />
    );
  }
  return (
    <section className="mt-3 flex flex-col gap-3">
      <InstanceDatabasesSectionHeader
        count={
          isUnavailableEmpty || isLoading ? null : filteredDatabases.length
        }
      />

      {databasesContent}
    </section>
  );
}

/** Total storage across databases, with its trend over the selected range. */
function StorageTile({
  metricPartialErrors,
  overview,
  range,
  response,
}: {
  metricPartialErrors: MetricPartialErrors;
  overview: InstanceOverview | undefined;
  range: MetricRange;
  response: QueryMetricsResponse | undefined;
}) {
  const series = seriesByMetric(response).get(MetricId.STORAGE_TOTAL_BYTES);
  const trend = formatTrend(series?.delta);
  return (
    <KpiTile
      caption="across all databases"
      delta={
        trend ? <DeltaChip suffix={range.shortLabel} trend={trend} /> : null
      }
      icon={HardDrive}
      label="Storage"
      notice={getMetricNotice(metricPartialErrors, "storage")}
      sparklineValues={sparklineValues(series)}
      value={
        overview?.storage ? formatBytes(overview.storage.totalSizeBytes) : "—"
      }
    />
  );
}

function metricsCardNotices(partialErrors: MetricPartialErrors): string[] {
  const notices: string[] = [];
  const connections = getMetricNotice(partialErrors, "connections");
  const cache = getMetricNotice(partialErrors, "cache");
  if (connections !== null) {
    notices.push(`Connections: ${connections}`);
  }
  if (cache !== null) {
    notices.push(`Cache hit: ${cache}`);
  }
  return notices;
}

/**
 * The overview composition: the metrics hero beside a rail (storage, live
 * connections), health across the full width, then the databases table.
 * Server facts live in the header; every card owns one fact.
 */
function InstanceOverviewContent({
  connectionStatus,
  databases,
  instance,
  instanceId,
  isUnavailable,
  liveData,
  navigateToDatabase,
  overview,
  partialErrors,
  queryState,
  searchRoute,
  serverInfo,
}: {
  connectionStatus: DbConnectionStatus;
  databases: DatabaseRow[];
  instance: InstanceRecord;
  instanceId: string;
  isUnavailable: boolean;
  liveData: OverviewLiveData;
  navigateToDatabase: ReturnType<typeof useDb>["navigateToDatabase"];
  overview: InstanceOverview | undefined;
  partialErrors: Status[];
  queryState: ReturnType<typeof useDb>["queryStates"]["databases"];
  searchRoute: UrlTableSearchRoute;
  serverInfo?: ServerInfo | undefined;
}) {
  const metricPartialErrors = getMetricPartialErrors(partialErrors);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        {connectionStatus === "connected" ? (
          <>
            <InstanceMetricsPanel
              className="xl:col-span-8"
              connectionsLimit={liveData.connectionsMax}
              isError={liveData.metricsError}
              isPending={liveData.metricsPending}
              isRefreshing={liveData.metricsRefreshing}
              notices={metricsCardNotices(metricPartialErrors)}
              onRangeChange={liveData.handleRangeChange}
              previousResponse={liveData.previousMetricsResponse}
              range={liveData.metricsRange}
              response={liveData.metricsResponse}
            />
            <div className="flex min-w-0 flex-col gap-3 xl:col-span-4">
              <StorageTile
                metricPartialErrors={metricPartialErrors}
                overview={overview}
                range={liveData.metricsRange}
                response={liveData.metricsResponse}
              />
              <InstanceConnectionsCard
                activity={liveData.health?.connectionActivity}
                className="flex-1"
                instanceId={instanceId}
                isPending={liveData.healthPending}
              />
            </div>
          </>
        ) : null}
        <InstanceHealthSection
          className="xl:col-span-12"
          connectionStatus={connectionStatus}
          health={liveData.health}
          healthPartialErrors={liveData.healthPartialErrors}
          healthPending={liveData.healthPending}
          instance={instance}
          serverInfo={serverInfo}
        />
      </div>
      <InstanceOverviewSection
        databases={databases}
        isUnavailable={isUnavailable}
        navigateToDatabase={navigateToDatabase}
        queryState={queryState}
        searchRoute={searchRoute}
        unavailableMessage="Database list is unavailable while this instance is not connected."
      />
    </div>
  );
}

type FormNotice = { message: string; variant: "error" | "success" } | null;
interface RefetchableQuery {
  refetch: () => Promise<unknown>;
}

function refetchInstancePageQuery(query: RefetchableQuery, area: string) {
  observeTask(query.refetch(), (error: unknown) => {
    handleQueryActionError(error, {
      action: "retry",
      area,
    });
  });
}

function refreshInstancePageData({
  activityQuery,
  configuredDatabase,
  extensionsQuery,
  healthQuery,
  instanceQuery,
  isConnected,
  metricsQuery,
  overviewQuery,
  previousMetricsQuery,
  retryInstanceCatalog,
  section,
  setMetricsAnchorMs,
  showActivityLiveData,
  showOverviewLiveData,
}: {
  activityQuery: RefetchableQuery;
  configuredDatabase: string;
  extensionsQuery: RefetchableQuery;
  healthQuery: RefetchableQuery;
  instanceQuery: RefetchableQuery;
  isConnected: boolean;
  metricsQuery: RefetchableQuery;
  overviewQuery: RefetchableQuery;
  previousMetricsQuery: RefetchableQuery;
  retryInstanceCatalog: () => Promise<unknown>;
  section: InstanceSection;
  setMetricsAnchorMs: Dispatch<SetStateAction<number>>;
  showActivityLiveData: boolean;
  showOverviewLiveData: boolean;
}) {
  refetchInstancePageQuery(instanceQuery, "console.instance");
  if (isConnected) {
    refetchInstancePageQuery(overviewQuery, "console.instance.overview");
  }
  if (showOverviewLiveData) {
    // Advance the metrics window to "now" — a plain refetch would re-query
    // the identical frozen interval and charts would never move forward.
    setMetricsAnchorMs(quantizedMetricsAnchor());
    refetchInstancePageQuery(metricsQuery, "console.instance.metrics");
    refetchInstancePageQuery(previousMetricsQuery, "console.instance.metrics");
    refetchInstancePageQuery(healthQuery, "console.instance.health");
  }
  if (showActivityLiveData) {
    refetchInstancePageQuery(activityQuery, "console.instance.activity");
  }
  if (isConnected && section === "overview" && configuredDatabase.length > 0) {
    refetchInstancePageQuery(extensionsQuery, "console.instance.extensions");
  }
  observeTask(retryInstanceCatalog(), (error: unknown) => {
    handleQueryActionError(error, {
      action: "retry",
      area: "console.instance.catalog",
    });
  });
}

async function saveInstanceConfiguration(
  editedInstance: Instance,
  updatePaths: string[],
  {
    instance,
    instanceQuery,
    isConfigManaged,
    isConnected,
    overviewQuery,
    setConfigFormResetKey,
    setFormNotice,
    updateInstanceMutation,
  }: {
    instance: InstanceRecord | undefined;
    instanceQuery: RefetchableQuery;
    isConfigManaged: boolean;
    isConnected: boolean;
    overviewQuery: RefetchableQuery;
    setConfigFormResetKey: Dispatch<SetStateAction<number>>;
    setFormNotice: Dispatch<SetStateAction<FormNotice>>;
    updateInstanceMutation: ReturnType<typeof useUpdateInstanceMutation>;
  }
): Promise<unknown> {
  if (!instance || isConfigManaged) {
    return undefined;
  }
  setFormNotice(null);
  try {
    await updateInstanceMutation.mutateAsync({
      instance: editedInstance,
      updateMask: { paths: updatePaths },
    });
    setFormNotice({
      message: "Instance configuration saved.",
      variant: "success",
    });
    toast.success("Instance configuration saved");
    await instanceQuery.refetch();
    // Remount the configuration form from the refetched instance so the
    // redacted password returns to blank and dirty state clears.
    setConfigFormResetKey((key) => key + 1);
    if (isConnected) {
      handleAsyncAction(() => overviewQuery.refetch())();
    }
  } catch (error) {
    return error;
  }
  return undefined;
}

async function deleteInstanceFromPage({
  deleteDestination,
  deleteDisabledReason,
  deleteInstanceMutation,
  instance,
  isConfigManaged,
  navigate,
  setFormNotice,
  setIsDeleteDialogOpen,
}: {
  deleteDestination: "/" | "/new-instance";
  deleteDisabledReason: string | null;
  deleteInstanceMutation: ReturnType<typeof useDeleteInstanceMutation>;
  instance: InstanceRecord | undefined;
  isConfigManaged: boolean;
  navigate: ReturnType<typeof useNavigate>;
  setFormNotice: Dispatch<SetStateAction<FormNotice>>;
  setIsDeleteDialogOpen: Dispatch<SetStateAction<boolean>>;
}) {
  if (!instance || isConfigManaged) {
    return;
  }
  if (isNonEmptyString(deleteDisabledReason)) {
    setIsDeleteDialogOpen(false);
    setFormNotice({
      message: deleteDisabledReason,
      variant: "error",
    });
    return;
  }
  setIsDeleteDialogOpen(false);
  try {
    await deleteInstanceMutation.mutateAsync({
      name: instance.name,
    });
    runDeleteNavigationFollowUp(
      navigate({
        replace: true,
        to: deleteDestination,
      })
    );
  } catch (error) {
    const uiError = normalizeAppUiError(error, {
      action: "delete instance",
      area: "console.instance.configuration",
      source: "mutation",
      surface: "inline",
    });
    setFormNotice({ message: uiError.message, variant: "error" });
  }
}

function getInstanceLiveDataVisibility({
  isConnected,
  section,
}: {
  isConnected: boolean;
  section: InstanceSection;
}) {
  if (!isConnected) {
    return {
      activity: false,
      overview: false,
    };
  }

  const activity = section === "activity";
  const overview = section === "overview";
  return {
    activity,
    overview,
  };
}

function getConnectedOverview({
  isConnected,
  overview,
}: {
  isConnected: boolean;
  overview: InstanceOverview | undefined;
}): InstanceOverview | undefined {
  if (!isConnected) {
    return undefined;
  }
  return overview;
}

function getInstalledExtensionCount(
  extensions:
    | readonly {
        installed: boolean;
      }[]
    | undefined
) {
  return extensions?.filter((extension) => extension.installed).length;
}

function getSettledMetricsResponse({
  data,
  isPlaceholderData,
}: {
  data: QueryMetricsResponse | undefined;
  isPlaceholderData: boolean;
}): QueryMetricsResponse | undefined {
  if (isPlaceholderData) {
    return undefined;
  }
  return data;
}

function useInstanceAccess() {
  const { can } = usePermissions();
  const managed = useIsConfigManagedInstances();
  return {
    managed,
    edit: !managed && can(Permission.INSTANCES_UPDATE),
    remove: !managed && can(Permission.INSTANCES_DELETE),
    connection: can(Permission.INSTANCES_CONNECTION_READ),
    activity: (visible: boolean) => visible && can(Permission.ACTIVITY_READ),
    metrics: (visible: boolean) => visible && can(Permission.METRICS_READ),
    extensions: (
      section: InstanceSection,
      connected: boolean,
      database: string
    ) =>
      section === "overview" &&
      connected &&
      database.length > 0 &&
      can(Permission.EXTENSIONS_READ),
  };
}

function BackendInstancePage({
  instanceId,
  searchRoute,
  section,
}: {
  instanceId: string;
  searchRoute: UrlTableSearchRoute;
  section: InstanceSection;
}) {
  const navigate = useNavigate({ from: searchRoute });
  const {
    databases,
    instances,
    navigateToDatabase,
    queryStates,
    retryInstanceCatalog,
    selectedInstance,
  } = useDb();
  const instanceQuery = useGetInstanceQuery(
    {
      name: buildInstanceName(instanceId),
    },
    {
      enabled: Boolean(instanceId),
      refetchOnWindowFocus: false,
    }
  );
  const instanceData = instanceQuery.data ?? {
    instance: undefined,
    serverInfo: undefined,
    partialErrors: undefined,
  };
  const { instance, serverInfo } = instanceData;
  const instanceName = buildInstanceName(instanceId);
  const credentialsUnreadable =
    instance !== undefined &&
    instance.credentialState !== Instance_CredentialState.UNSPECIFIED;
  useEffect(
    function redirectUnreadableCredentialsToConfiguration() {
      if (!(credentialsUnreadable && section === "overview")) {
        return;
      }

      handleNavigationResult(
        navigate({
          params: { instanceId },
          replace: true,
          to: "/instances/$instanceId/configuration",
        }),
        {
          area: "console.instance.credentials-recovery",
        }
      );
    },
    [credentialsUnreadable, instanceId, navigate, section]
  );
  const isConnected = selectedInstance?.status === "connected";

  const access = useInstanceAccess();
  const overviewQuery = useGetInstanceOverviewQuery(
    {
      name: instanceName,
    },
    {
      enabled: access.activity(isConnected),
      refetchOnWindowFocus: false,
    }
  );
  const overview = getConnectedOverview({
    isConnected,
    overview: overviewQuery.data?.instanceOverview,
  });
  const liveDataVisibility = getInstanceLiveDataVisibility({
    isConnected,
    section,
  });
  // Metrics range is local to this mounted instance page.
  const [metricsRangeHours, setMetricsRangeHours] = useState(
    DEFAULT_METRIC_RANGE.hours
  );
  // One shared anchor for both metrics windows (they must tile exactly);
  // advanced on explicit refresh so the queried window moves forward.
  const [metricsAnchorMs, setMetricsAnchorMs] = useState(
    quantizedMetricsAnchor
  );
  const metricsQuery = useInstanceMetricsQuery({
    instanceId,
    anchorMs: metricsAnchorMs,
    rangeHours: metricsRangeHours,
    options: {
      enabled: access.metrics(liveDataVisibility.overview),
      // Hold the previous window's charts (dimmed) while a range switch loads,
      // instead of flashing the skeleton and jumping layout.
      placeholderData: (previous) => previous,
      refetchOnWindowFocus: false,
    },
  });
  const previousMetricsQuery = useInstancePreviousMetricsQuery({
    instanceId,
    anchorMs: metricsAnchorMs,
    rangeHours: metricsRangeHours,
    options: {
      enabled: access.metrics(liveDataVisibility.overview),
      placeholderData: (previous) => previous,
      refetchOnWindowFocus: false,
    },
  });
  const healthQuery = useCheckInstanceHealthQuery(
    {
      name: instanceName,
    },
    {
      enabled: access.activity(liveDataVisibility.overview),
      refetchOnWindowFocus: false,
    }
  );
  const activityQuery = useCheckInstanceActivityQuery(
    {
      name: instanceName,
    },
    {
      enabled: access.activity(liveDataVisibility.activity),
      refetchOnWindowFocus: false,
    }
  );
  const configuredDatabase = instance?.config?.database ?? "";
  // Full (unfiltered) inventory for the configured database: the health
  // facts header shows the installed extension count.
  const extensionsQuery = useListAllExtensionsQuery(
    extensionsForDatabaseQueryInput({
      databaseId: configuredDatabase,
      instanceId,
    }),
    {
      enabled: access.extensions(section, isConnected, configuredDatabase),
      refetchOnWindowFocus: false,
    }
  );
  const isConfigManaged = access.managed;
  const inlineOptions = useInlineMutationOptions();
  const updateInstanceMutation = useUpdateInstanceMutation(inlineOptions);
  const deleteInstanceMutation = useDeleteInstanceMutation(inlineOptions);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [configFormResetKey, setConfigFormResetKey] = useState(0);
  const [formNotice, setFormNotice] = useState<{
    message: string;
    variant: "error" | "success";
  } | null>(null);
  const isInstanceMutationPending =
    updateInstanceMutation.isPending || deleteInstanceMutation.isPending;
  const loader = createResourceLoader(instanceQuery, "console.instance");
  const dependencyError = [
    instanceQuery.error,
    queryStates.instances.error,
    queryStates.databases.error,
  ].find((error) => error !== null && error !== undefined);
  const isRefreshing = instanceQuery.isFetching;
  const deleteDisabledReason = getInstanceDeleteDisabledReason({
    credentialsUnreadable,
    instanceCatalogHasData: queryStates.instances.hasData,
    instanceCatalogHasError: Boolean(queryStates.instances.error),
    instanceCatalogHasResolved: queryStates.instances.hasResolved,
    instanceCount: instances.length,
  });
  const deleteDestination = getInstanceDeleteDestination({
    credentialsUnreadable,
    deleteDisabledReason,
    instanceCount: instances.length,
  });
  const handleRefresh = () => {
    refreshInstancePageData({
      activityQuery,
      configuredDatabase,
      extensionsQuery,
      healthQuery,
      instanceQuery,
      isConnected,
      metricsQuery,
      overviewQuery,
      previousMetricsQuery,
      retryInstanceCatalog,
      section,
      setMetricsAnchorMs,
      showActivityLiveData: liveDataVisibility.activity,
      showOverviewLiveData: liveDataVisibility.overview,
    });
  };
  const handleInvalidSave = (
    message = "Fix the highlighted fields, then save again."
  ) => {
    setFormNotice({
      message,
      variant: "error",
    });
  };
  const handleSave = (editedInstance: Instance, updatePaths: string[]) =>
    saveInstanceConfiguration(editedInstance, updatePaths, {
      instance,
      instanceQuery,
      isConfigManaged: !access.edit,
      isConnected,
      overviewQuery,
      setConfigFormResetKey,
      setFormNotice,
      updateInstanceMutation,
    });
  const handleDelete = () =>
    deleteInstanceFromPage({
      deleteDestination,
      deleteDisabledReason,
      deleteInstanceMutation,
      instance,
      isConfigManaged: !access.remove,
      navigate,
      setFormNotice,
      setIsDeleteDialogOpen,
    });
  const databasesUnavailable =
    queryStates.databases.isSuppressed && !queryStates.databases.hasData;
  return (
    <ResourcePageState
      {...loader.pageStateProps}
      notFoundState={<InstanceNotFoundState />}
      title="Loading instance"
    >
      {instance
        ? renderLoadedInstancePageContent({
            access,
            configFormResetKey,
            connectionStatus: selectedInstance?.status ?? "disconnected",
            databases,
            databasesUnavailable,
            dependencyError,
            deleteDisabledReason,
            deletePending: deleteInstanceMutation.isPending,
            extensionsInstalledCount: getInstalledExtensionCount(
              extensionsQuery.data?.extensions
            ),
            formNotice,
            instance,
            instanceId,
            isConfigManaged,
            isDeleteDialogOpen,
            isInstanceMutationPending,
            isRefreshing,
            lastRefreshedAt: instanceQuery.dataUpdatedAt,
            liveData: buildInstanceLiveData({
              activityQuery,
              healthQuery,
              metricsQuery,
              previousMetricsQuery,
              overview,
              metricsRangeHours,
              setMetricsRangeHours,
            }),
            navigateToDatabase,
            onDelete: handleAsyncAction(handleDelete),
            onInvalidSave: handleInvalidSave,
            onOpenDeleteDialogChange: setIsDeleteDialogOpen,
            onRefresh: handleRefresh,
            onSave: handleSave,
            overview,
            partialErrors: getVisiblePartialErrors(isConnected, [
              ...(instanceData.partialErrors ?? []),
              ...(overviewQuery.data?.partialErrors ?? []),
            ]),
            queryState: queryStates.databases,
            searchRoute,
            section,
            serverInfo,
          })
        : null}
    </ResourcePageState>
  );
}

function buildInstanceLiveData({
  activityQuery,
  healthQuery,
  metricsQuery,
  previousMetricsQuery,
  overview,
  metricsRangeHours,
  setMetricsRangeHours,
}: {
  activityQuery: ReturnType<typeof useCheckInstanceActivityQuery>;
  healthQuery: ReturnType<typeof useCheckInstanceHealthQuery>;
  metricsQuery: ReturnType<typeof useInstanceMetricsQuery>;
  previousMetricsQuery: ReturnType<typeof useInstancePreviousMetricsQuery>;
  overview: Parameters<typeof renderLoadedInstancePageContent>[0]["overview"];
  metricsRangeHours: number;
  setMetricsRangeHours: (hours: number) => void;
}) {
  return {
    activity: activityQuery.data?.activity,
    lockStatistics: activityQuery.data?.lockStatistics,
    activityPartialErrors: activityQuery.data?.partialErrors,
    activityPending: activityQuery.isPending,
    activityRefreshing: activityQuery.isFetching && !activityQuery.isPending,
    activityUpdatedAt: activityQuery.dataUpdatedAt,
    connectionsMax: overview?.connections?.maxConnections,
    handleRangeChange: setMetricsRangeHours,
    health: healthQuery.data?.health,
    healthPartialErrors: healthQuery.data?.partialErrors,
    healthPending: healthQuery.isPending,
    metricsError: metricsQuery.isError,
    metricsPending: metricsQuery.isPending,
    metricsRange: metricRangeByHours(metricsRangeHours),
    metricsRefreshing: metricsQuery.isPlaceholderData,
    metricsResponse: metricsQuery.data,
    // While a range switch still shows the OLD window as placeholder
    // data, suppress the overlay: shifting the old range's points by
    // the new range's window length would draw it at wrong times.
    previousMetricsResponse: getSettledMetricsResponse({
      data: previousMetricsQuery.data,
      isPlaceholderData: previousMetricsQuery.isPlaceholderData,
    }),
  };
}

function renderLoadedInstancePageContent({
  access,
  configFormResetKey,
  connectionStatus,
  databases,
  databasesUnavailable,
  dependencyError,
  deleteDisabledReason,
  deletePending,
  extensionsInstalledCount,
  formNotice,
  instance,
  instanceId,
  isConfigManaged,
  isDeleteDialogOpen,
  isInstanceMutationPending,
  isRefreshing,
  lastRefreshedAt,
  liveData,
  navigateToDatabase,
  onDelete,
  onInvalidSave,
  onOpenDeleteDialogChange,
  onRefresh,
  onSave,
  overview,
  partialErrors,
  queryState,
  searchRoute,
  section,
  serverInfo,
}: {
  access: ReturnType<typeof useInstanceAccess>;
  configFormResetKey: number;
  connectionStatus: DbConnectionStatus;
  databases: DatabaseRow[];
  databasesUnavailable: boolean;
  dependencyError: unknown;
  deleteDisabledReason: string | null;
  deletePending: boolean;
  extensionsInstalledCount: number | undefined;
  formNotice: { message: string; variant: "error" | "success" } | null;
  instance: InstanceRecord;
  instanceId: string;
  isConfigManaged: boolean;
  isDeleteDialogOpen: boolean;
  isInstanceMutationPending: boolean;
  isRefreshing: boolean;
  lastRefreshedAt: number;
  liveData: OverviewLiveData;
  navigateToDatabase: ReturnType<typeof useDb>["navigateToDatabase"];
  onDelete: () => void;
  onInvalidSave: Parameters<
    typeof InstanceConfigurationSection
  >[0]["onInvalidSave"];
  onOpenDeleteDialogChange: (open: boolean) => void;
  onRefresh: () => void;
  onSave: Parameters<typeof InstanceConfigurationSection>[0]["onSave"];
  overview: InstanceOverview | undefined;
  partialErrors: Status[];
  queryState: ReturnType<typeof useDb>["queryStates"]["databases"];
  searchRoute: UrlTableSearchRoute;
  section: InstanceSection;
  serverInfo: ServerInfo | undefined;
}) {
  let sectionContent: React.ReactNode;
  if (section === "configuration") {
    sectionContent = (
      <>
        {isConfigManaged ? <ConfigManagedNotice /> : null}
        <Suspense
          fallback={
            <AsyncSectionState
              hasContent={false}
              isPending={true}
              loadingMessage="Loading configuration…"
            />
          }
        >
          <InstanceConfigurationSection
            canEdit={access.edit}
            formNotice={formNotice}
            instance={instance}
            isConfigManaged={isConfigManaged}
            key={`${instance.name}:${configFormResetKey}`}
            onInvalidSave={onInvalidSave}
            onSave={onSave}
            pending={isInstanceMutationPending}
          />
        </Suspense>
        {access.remove ? (
          <InstanceDangerZoneSection
            deleteDisabledReason={deleteDisabledReason}
            instanceDisplayName={instance.displayName}
            onDelete={() => {
              onOpenDeleteDialogChange(true);
            }}
            pending={isInstanceMutationPending}
          />
        ) : null}
      </>
    );
  } else if (section === "activity") {
    sectionContent = (
      <InstanceActivityPage
        activity={liveData.activity}
        connectionStatus={connectionStatus}
        lastRefreshedLabel={getLastRefreshedLabel(liveData.activityUpdatedAt)}
        lockStatistics={liveData.lockStatistics}
        onRefresh={onRefresh}
        partialErrors={liveData.activityPartialErrors}
        pending={liveData.activityPending}
        refreshing={liveData.activityRefreshing}
        searchRoute={searchRoute}
      />
    );
  } else {
    sectionContent = (
      <InstanceOverviewContent
        connectionStatus={connectionStatus}
        databases={databases}
        instance={instance}
        instanceId={instanceId}
        isUnavailable={databasesUnavailable}
        liveData={liveData}
        navigateToDatabase={navigateToDatabase}
        overview={overview}
        partialErrors={partialErrors}
        queryState={queryState}
        searchRoute={searchRoute}
        serverInfo={serverInfo}
      />
    );
  }

  return (
    <>
      <div className="flex flex-col gap-8">
        {Boolean(dependencyError) ? (
          <div className="space-y-2">
            <AppInlineError
              error={normalizeAppUiError(dependencyError, {
                area: "console.instance",
                source: "query",
              })}
              onRetry={() => {
                onRefresh();

                return undefined;
              }}
            />
            <p className="text-xs text-muted-foreground" role="status">
              Showing the last loaded data until refresh succeeds.
            </p>
          </div>
        ) : null}
        {/* The activity view brings its own heading + live stats and refreshes
            on its own cadence, so the shared instance header (and its KPI bar)
            would just duplicate that chrome. */}
        {section === "activity" ? null : (
          <InstancePageHeader
            connectionStatus={connectionStatus}
            databasesState={{
              count: databases.length,
              error: queryState.error ?? undefined,
              isPending: queryState.status === "pending",
              isUnavailable: databasesUnavailable,
            }}
            dependencyError={dependencyError}
            extensionsInstalledCount={extensionsInstalledCount}
            instance={instance}
            instanceId={instanceId}
            isConfigManaged={!access.edit}
            isRefreshing={isRefreshing}
            lastRefreshedAt={lastRefreshedAt}
            metricsResponse={liveData.metricsResponse}
            onRefresh={onRefresh}
            overview={overview}
            partialErrors={partialErrors}
            serverInfo={serverInfo}
            showStats={section !== "overview"}
          />
        )}

        {sectionContent}
      </div>

      <InstanceDeleteDialog
        instanceDisplayName={instance.displayName}
        instanceResourceName={instance.name}
        onConfirm={onDelete}
        onOpenChange={onOpenDeleteDialogChange}
        open={isDeleteDialogOpen}
        pending={deletePending}
      />
    </>
  );
}

export { BackendInstancePage };
