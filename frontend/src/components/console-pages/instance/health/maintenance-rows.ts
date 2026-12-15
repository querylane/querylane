import { formatTimeAgo } from "@/components/console-pages/instance/health/health-formatters";
import type {
  HealthRowDetail,
  HealthRowModel,
} from "@/components/console-pages/instance/health/health-status";
import { toneFromHealthCheckStatus } from "@/components/console-pages/instance/health/health-status";
import { observationAvailabilityLabel } from "@/components/console-pages/instance/health/pg19-observation";
import { unavailableRow } from "@/components/console-pages/instance/health/unavailable-row";
import { formatInsightMs } from "@/lib/query/insights";
import { isNonEmptyString } from "@/lib/value-guards";
import type {
  AutovacuumHealth,
  LockStatistics,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { ObservationAvailability } from "@/protogen/querylane/console/v1alpha1/observation_pb";

const buildAutovacuumRow = (
  autovacuum: AutovacuumHealth | undefined,
  reason: string | undefined
) => {
  if (!autovacuum) {
    return unavailableRow({ id: "autovacuum", label: "Autovacuum", reason });
  }

  const lastRunAgo = formatTimeAgo(autovacuum.lastAutovacuumAt);

  const summary =
    autovacuum.summary.trim() ||
    [
      `${autovacuum.runningWorkers} of ${autovacuum.maxWorkers} workers`,
      isNonEmptyString(lastRunAgo)
        ? `last ran ${lastRunAgo}`
        : "no runs observed",
    ].join(" · ");

  return {
    detail: [
      {
        label: "Running workers",
        value: `${autovacuum.runningWorkers} of ${autovacuum.maxWorkers}`,
      },
      {
        label: "Last autovacuum",
        value: lastRunAgo ?? "Not observed yet",
      },
    ],
    id: "autovacuum",
    label: "Autovacuum",
    summary,
    tone: toneFromHealthCheckStatus(autovacuum.status),
  } satisfies HealthRowModel;
};

const buildLockStatisticsRow = (
  statistics: LockStatistics,
  reason: string | undefined
) => {
  const available =
    statistics.availability === ObservationAvailability.AVAILABLE;

  const detail: HealthRowDetail[] = [
    {
      label: "Observation",
      value: observationAvailabilityLabel(statistics.availability),
    },
  ];

  if (available) {
    detail.push(
      {
        label: "Completed waits",
        value: statistics.byType
          .reduce((total, row) => total + row.waits, 0n)
          .toLocaleString(),
      },
      {
        label: "Cumulative wait time",
        value: formatInsightMs(
          statistics.byType.reduce((total, row) => total + row.waitTimeMs, 0)
        ),
      },
      {
        label: "Fast-path capacity misses",
        value: statistics.byType
          .reduce((total, row) => total + row.fastpathExceeded, 0n)
          .toLocaleString(),
      },
      {
        label: "Scope",
        value: "Instance-wide, since statistics reset; not current blockers",
      }
    );
  }

  let summary =
    statistics.summary.trim() ||
    (available
      ? "Cumulative completed waits exceeding deadlock_timeout"
      : observationAvailabilityLabel(statistics.availability));

  if (isNonEmptyString(reason)) {
    summary = reason;
  }

  return {
    detail,
    id: "lock-statistics",
    label: "Lock statistics",
    summary,
    tone: available ? "ok" : "muted",
  } satisfies HealthRowModel;
};

export { buildAutovacuumRow, buildLockStatisticsRow };
