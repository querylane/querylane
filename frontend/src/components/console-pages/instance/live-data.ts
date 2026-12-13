import type { renderLoadedInstancePageContent } from "@/components/console-pages/instance/loaded-content";
import type { InstanceSection } from "@/components/console-pages/instance/page-types";
import type {
  useCheckInstanceActivityQuery,
  useCheckInstanceHealthQuery,
} from "@/hooks/api/instance/observability";
import type {
  useInstanceMetricsQuery,
  useInstancePreviousMetricsQuery,
} from "@/hooks/api/metrics";
import { metricRangeByHours } from "@/lib/metrics/ranges";
import type { Status } from "@/protogen/google/rpc/status_pb";
import type { InstanceOverview } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import type { QueryMetricsResponse } from "@/protogen/querylane/console/v1alpha1/metrics_pb";

function getVisiblePartialErrors(
  isConnected: boolean,
  partialErrors: Status[] | undefined
) {
  if (!isConnected) {
    return [] satisfies Status[];
  }

  return partialErrors ?? [];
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
}) {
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
}) {
  if (isPlaceholderData) {
    return undefined;
  }

  return data;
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
    previousMetricsResponse: getSettledMetricsResponse({
      data: previousMetricsQuery.data,
      isPlaceholderData: previousMetricsQuery.isPlaceholderData,
    }),
  };
}

export {
  buildInstanceLiveData,
  getConnectedOverview,
  getInstalledExtensionCount,
  getInstanceLiveDataVisibility,
  getVisiblePartialErrors,
};
