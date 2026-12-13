import type { Dispatch, SetStateAction } from "react";
import type {
  InstanceSection,
  RefetchableQuery,
} from "@/components/console-pages/instance/page-types";
import { quantizedMetricsAnchor } from "@/hooks/api/metrics";
import { handleQueryActionError } from "@/lib/query/action-errors";

function refetchInstancePageQuery(query: RefetchableQuery, area: string) {
  query.refetch().catch((error: unknown) => {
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

  retryInstanceCatalog().catch((error: unknown) => {
    handleQueryActionError(error, {
      action: "retry",
      area: "console.instance.catalog",
    });
  });
}

export { refreshInstancePageData };
