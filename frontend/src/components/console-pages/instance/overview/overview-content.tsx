import { HardDrive } from "lucide-react";
import type { InstanceRecord } from "@/components/console-pages/instance/configuration/instance-record";
import { InstanceOverviewSection } from "@/components/console-pages/instance/databases-section";
import { InstanceHealthSection } from "@/components/console-pages/instance/health/instance-health-section";
import { InstanceConnectionsCard } from "@/components/console-pages/instance/overview/instance-connections-card";
import { InstanceMetricsPanel } from "@/components/console-pages/instance/overview/instance-metrics-panel";
import { getMetricNotice } from "@/components/console-pages/instance/overview/metric-availability";
import type {
  DatabaseRow,
  OverviewLiveData,
} from "@/components/console-pages/instance/page-types";
import {
  DeltaChip,
  KpiTile,
} from "@/components/console-pages/layout/metric-display";
import type { useDb } from "@/lib/database/context-state";
import {
  getMetricPartialErrors,
  type MetricPartialErrors,
} from "@/lib/instance/health";
import type { MetricRange } from "@/lib/metrics/ranges";
import { seriesByMetric, sparklineValues } from "@/lib/metrics/series";
import { formatTrend } from "@/lib/metrics/trend";
import type { DbConnectionStatus } from "@/lib/resources/connection-status";
import { formatBytes } from "@/lib/resources/format";
import type { UrlTableSearchRoute } from "@/lib/routes/search-state";
import type { Status } from "@/protogen/google/rpc/status_pb";
import type {
  InstanceOverview,
  ServerInfo,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import {
  MetricId,
  type QueryMetricsResponse,
} from "@/protogen/querylane/console/v1alpha1/metrics_pb";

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

function metricsCardNotices(partialErrors: MetricPartialErrors) {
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

export { InstanceOverviewContent };
