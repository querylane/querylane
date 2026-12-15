import { keepPreviousData } from "@tanstack/react-query";
import { useState } from "react";
import {
  extensionsForDatabaseQueryInput,
  useListAllExtensionsQuery,
} from "@/hooks/api/extension";
import type { useGetInstanceQuery } from "@/hooks/api/instance/detail";
import {
  useCheckInstanceActivityQuery,
  useCheckInstanceHealthQuery,
  useGetInstanceOverviewQuery,
} from "@/hooks/api/instance/observability";
import {
  quantizedMetricsAnchor,
  useInstanceMetricsQuery,
  useInstancePreviousMetricsQuery,
} from "@/hooks/api/metrics";
import { DEFAULT_METRIC_RANGE, metricRangeByHours } from "@/lib/metrics/ranges";
import { buildInstanceName } from "@/lib/resources/names";
import type { useInstanceAccess } from "./page-access";
import type { InstanceSection, OverviewLiveData } from "./page-types";
import { refreshEnabledQuery, refreshPageData } from "./refresh-data";

const enabledData = <T>({
  data,
  isEnabled,
}: {
  data: T;
  isEnabled: boolean;
}) => (isEnabled ? data : undefined);

const useOverviewMetrics = (instanceId: string, enabled: boolean) => {
  const [rangeHours, setRangeHours] = useState(DEFAULT_METRIC_RANGE.hours);
  const [anchorMs, setAnchorMs] = useState(quantizedMetricsAnchor);

  const parameters = {
    instanceId,
    anchorMs,
    rangeHours,
    options: {
      enabled,
      placeholderData: keepPreviousData,
      refetchOnWindowFocus: false,
    },
  };

  const current = useInstanceMetricsQuery(parameters);
  const previous = useInstancePreviousMetricsQuery(parameters);

  const refreshMetrics = () => {
    if (!enabled) {
      return;
    }

    const next = quantizedMetricsAnchor();

    if (next !== anchorMs) {
      setAnchorMs(next);

      return;
    }

    refreshEnabledQuery(current, "console.instance.metrics");

    refreshEnabledQuery(previous, "console.instance.metrics");
  };

  return {
    refreshMetrics,
    data: {
      handleRangeChange: setRangeHours,
      metricsError: current.isError,
      metricsPending: current.isPending,
      metricsRange: metricRangeByHours(rangeHours),
      metricsRefreshing: current.isPlaceholderData,
      metricsResponse: enabledData(current),
      previousMetricsResponse: previous.isPlaceholderData
        ? undefined
        : enabledData(previous),
    },
  };
};

const readActivityData = (
  activityQuery: ReturnType<typeof useCheckInstanceActivityQuery>,
  healthQuery: ReturnType<typeof useCheckInstanceHealthQuery>
) => {
  const activity = enabledData(activityQuery);
  const health = enabledData(healthQuery);

  return {
    activity: activity?.activity,
    lockStatistics: activity?.lockStatistics,
    activityPartialErrors: activity?.partialErrors,
    activityPending: activityQuery.isPending,
    activityRefreshing: activityQuery.isFetching && !activityQuery.isPending,
    activityUpdatedAt: activityQuery.dataUpdatedAt,
    health: health?.health,
    healthPartialErrors: health?.partialErrors,
    healthPending: healthQuery.isPending,
  };
};

const useInstalledExtensions = ({
  instanceId,
  configuredDatabase,
  canRead,
  onOverview,
}: {
  instanceId: string;
  configuredDatabase: string;
  canRead: boolean;
  onOverview: boolean;
}) => {
  const showCount = canRead && configuredDatabase.length > 0;

  const extensionsQuery = useListAllExtensionsQuery(
    extensionsForDatabaseQueryInput({
      databaseId: configuredDatabase,
      instanceId,
    }),
    {
      enabled: showCount && onOverview,
      refetchOnWindowFocus: false,
    }
  );

  const installed = showCount
    ? extensionsQuery.data?.extensions.filter(
        (extension) => extension.installed
      ).length
    : undefined;

  return { extensionsQuery, extensionsInstalledCount: installed };
};

const useInstanceLiveData = ({
  access,
  instanceId,
  instanceQuery,
  isConnected,
  retryInstanceCatalog,
  section,
}: {
  access: ReturnType<typeof useInstanceAccess>;
  instanceId: string;
  instanceQuery: ReturnType<typeof useGetInstanceQuery>;
  isConnected: boolean;
  retryInstanceCatalog: () => Promise<unknown>;
  section: InstanceSection;
}) => {
  const input = { name: buildInstanceName(instanceId) };
  const onOverview = isConnected && section === "overview";

  const configuredDatabase =
    instanceQuery.data?.instance?.config?.database ?? "";

  const overviewQuery = useGetInstanceOverviewQuery(input, {
    enabled: isConnected && access.activity,
    refetchOnWindowFocus: false,
  });

  const { refreshMetrics, data: metrics } = useOverviewMetrics(
    instanceId,
    onOverview && access.metrics
  );

  const healthQuery = useCheckInstanceHealthQuery(input, {
    enabled: onOverview && access.activity,
    refetchOnWindowFocus: false,
  });

  const activityQuery = useCheckInstanceActivityQuery(input, {
    enabled: isConnected && section === "activity" && access.activity,
    refetchOnWindowFocus: false,
  });

  const { extensionsQuery, extensionsInstalledCount } = useInstalledExtensions({
    instanceId,
    configuredDatabase,
    canRead: access.extensions && isConnected,
    onOverview,
  });

  const handleRefresh = () => {
    refreshEnabledQuery(instanceQuery, "console.instance");

    refreshEnabledQuery(overviewQuery, "console.instance.overview");

    refreshMetrics();

    refreshEnabledQuery(healthQuery, "console.instance.health");

    refreshEnabledQuery(activityQuery, "console.instance.activity");

    refreshEnabledQuery(extensionsQuery, "console.instance.extensions");

    refreshPageData(retryInstanceCatalog, "console.instance.catalog");
  };

  const summary = enabledData(overviewQuery);
  const overview = summary?.instanceOverview;

  const liveData = {
    ...metrics,
    ...readActivityData(activityQuery, healthQuery),
    activityUnavailable: access.activityUnavailable,
    metricsUnavailable: access.metricsUnavailable,
    connectionsMax: overview?.connections?.maxConnections,
  } satisfies OverviewLiveData;

  return {
    extensionsInstalledCount,
    handleRefresh,
    liveData,
    overview,
    overviewQuery,
    partialErrors: isConnected
      ? [
          ...(instanceQuery.data?.partialErrors ?? []),
          ...(summary?.partialErrors ?? []),
        ]
      : [],
  };
};

export { useInstanceLiveData };
