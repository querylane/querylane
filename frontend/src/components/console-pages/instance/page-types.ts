import type { useDb } from "@/lib/database/context-state";
import type { MetricRange } from "@/lib/metrics/ranges";
import type { Status } from "@/protogen/google/rpc/status_pb";
import type {
  ConnectionActivityHealth,
  InstanceHealth,
  LockStatistics,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import type { QueryMetricsResponse } from "@/protogen/querylane/console/v1alpha1/metrics_pb";

type InstanceSection = "activity" | "configuration" | "overview";

interface OverviewLiveData {
  activity: ConnectionActivityHealth | undefined;
  activityPartialErrors: Status[] | undefined;
  activityPending: boolean;
  activityRefreshing: boolean;
  activityUnavailable: string | undefined;
  activityUpdatedAt: number;
  connectionsMax: number | undefined;
  handleRangeChange: (rangeHours: number) => void;
  health: InstanceHealth | undefined;
  healthPartialErrors: Status[] | undefined;
  healthPending: boolean;
  lockStatistics: LockStatistics | undefined;
  metricsError: boolean;
  metricsPending: boolean;
  metricsRange: MetricRange;
  metricsRefreshing: boolean;
  metricsResponse: QueryMetricsResponse | undefined;
  metricsUnavailable: string | undefined;
  previousMetricsResponse: QueryMetricsResponse | undefined;
}

type DatabaseRow = ReturnType<typeof useDb>["databases"][number];

type FormNotice = { message: string; variant: "error" | "success" } | null;

interface RefetchableQuery {
  isEnabled: boolean;
  refetch: () => Promise<unknown>;
}

export type {
  DatabaseRow,
  FormNotice,
  InstanceSection,
  OverviewLiveData,
  RefetchableQuery,
};
