import { Link } from "@tanstack/react-router";
import { RefreshCw, Server, TriangleExclamationPoint } from "lucide-react";
import { Fragment } from "react";
import type { InstanceRecord } from "@/components/console-pages/instance/configuration/instance-record";
import { getMetricNotice } from "@/components/console-pages/instance/overview/metric-availability";
import { getLastRefreshedLabel } from "@/components/console-pages/instance/refresh-label";
import {
  StatCell,
  StatStrip,
} from "@/components/console-pages/layout/stat-strip";
import {
  CopyableHost,
  SummaryCountValue,
} from "@/components/console-pages/layout/summary-stats";
import { AppInlineError } from "@/components/shell/errors/error-view";
import { Button } from "@/components/ui/buttons/button";
import { buttonVariants } from "@/components/ui/buttons/variants";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";
import { StatusIndicator } from "@/components/ui/feedback/status-indicator";
import { Badge } from "@/components/ui/querylane/content/badge";
import { useMinimumSpin } from "@/hooks/use-minimum-spin";
import { createInstanceConnectionUiError } from "@/lib/instance/connection-error";
import type { MetricPartialErrors } from "@/lib/instance/health";
import { getMetricPartialErrors } from "@/lib/instance/health";
import { seriesByMetric, sparklineValues } from "@/lib/metrics/series";
import { parsePostgresPlatform } from "@/lib/postgres/platform";
import { formatReplicationRole } from "@/lib/protobuf-enums";
import type { DbConnectionStatus } from "@/lib/resources/connection-status";
import { formatBytes, formatUptime } from "@/lib/resources/format";
import { isNonEmptyString } from "@/lib/value-guards";
import type { Status } from "@/protogen/google/rpc/status_pb";
import type {
  InstanceOverview,
  ServerInfo,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { ServerInfo_ReplicationRole } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import type { QueryMetricsResponse } from "@/protogen/querylane/console/v1alpha1/metrics_pb";
import { MetricId } from "@/protogen/querylane/console/v1alpha1/metrics_pb";

const PERCENT_MULTIPLIER = 100;

const getConnectionPct = (overview: InstanceOverview | undefined) => {
  const connections = overview?.connections;

  return connections && connections.maxConnections > 0
    ? (connections.totalConnections / connections.maxConnections) *
        PERCENT_MULTIPLIER
    : undefined;
};

interface InstancePageHeaderDatabasesState {
  count: number;
  error?: unknown;
  isPending: boolean;
  isUnavailable: boolean;
}

const connectionsCaption = (overview: InstanceOverview | undefined) => {
  const connections = overview?.connections;
  const pct = getConnectionPct(overview);
  const percentage = pct === undefined ? "" : ` · ${Math.round(pct)}%`;

  return connections
    ? `of ${connections.maxConnections.toLocaleString()} max${percentage}`
    : undefined;
};

const CoreInstanceStatsBar = ({
  databasesState,
  metricPartialErrors,
  metricsResponse,
  overview,
}: {
  databasesState: InstancePageHeaderDatabasesState;
  metricPartialErrors: MetricPartialErrors;
  metricsResponse?: QueryMetricsResponse | undefined;
  overview?: InstanceOverview | undefined;
}) => {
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
};

const ReplicationRoleBadge = ({
  serverInfo,
}: {
  serverInfo: ServerInfo | undefined;
}) => {
  const role = serverInfo?.replicationRole;

  if (role === undefined || role === ServerInfo_ReplicationRole.UNSPECIFIED) {
    return null;
  }

  return (
    <Badge presentation="status" variant="default">
      {formatReplicationRole(role)}
    </Badge>
  );
};

const InstanceConnectionStatusBadge = ({
  connectionStatus,
  dependencyUnavailable,
}: {
  connectionStatus: DbConnectionStatus;
  dependencyUnavailable: boolean;
}) => {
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
};

const InstanceHostChip = ({ instance }: { instance: InstanceRecord }) => {
  const { config } = instance;

  if (!(config && isNonEmptyString(config.host))) {
    return null;
  }

  return (
    <span className="ml-1.5 inline-flex min-w-0 items-center rounded-md bg-muted py-px pl-2 font-mono text-xs text-foreground">
      <CopyableHost host={config.host} port={config.port} />
    </span>
  );
};

const InstanceMetaLine = ({
  extensionsInstalledCount,
  instance,
  serverInfo,
}: {
  extensionsInstalledCount: number | undefined;
  instance: InstanceRecord;
  serverInfo?: ServerInfo | undefined;
}) => {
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
};

const InstancePageHeader = ({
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
}) => {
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
            <output className="block text-xs text-muted-foreground">
              Showing the last loaded data until the connection succeeds.
            </output>
          </div>
        ) : null}
      </div>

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
};

export { InstancePageHeader };
