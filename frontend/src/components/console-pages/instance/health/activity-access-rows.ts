import {
  formatShortDuration,
  formatTimeAgo,
  formatYesNo,
  PERCENT_MULTIPLIER,
} from "@/components/console-pages/instance/health/health-formatters";
import type {
  HealthRowDetail,
  HealthRowModel,
} from "@/components/console-pages/instance/health/health-status";
import { toneFromHealthCheckStatus } from "@/components/console-pages/instance/health/health-status";
import { unavailableRow } from "@/components/console-pages/instance/health/unavailable-row";
import { isNonEmptyString } from "@/lib/value-guards";
import type {
  ConnectionActivityHealth,
  PgStatStatementsHealth,
  StatsAccessHealth,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

const buildConnectionActivityRow = (
  activity: ConnectionActivityHealth | undefined,
  reason: string | undefined
) => {
  if (!activity) {
    return unavailableRow({ id: "connections", label: "Connections", reason });
  }

  const lockWaiters = activity.waitingForLockConnections;

  const summary = [
    `${Math.round(activity.utilizationRatio * PERCENT_MULTIPLIER)}% used`,
    `${activity.activeConnections} active`,
    lockWaiters > 0 ? `${lockWaiters} waiting on locks` : "no lock waits",
  ].join(" · ");

  const longRunning = activity.longRunningTransactionConnections;
  const longestSeconds = Number(activity.longestTransactionSeconds);

  return {
    detail: [
      {
        label: "Total connections",
        value: `${activity.totalConnections} of ${activity.maxConnections}`,
      },
      { label: "Active", value: String(activity.activeConnections) },
      { label: "Idle", value: String(activity.idleConnections) },
      {
        label: "Idle in transaction",
        value: String(activity.idleInTransactionConnections),
      },
      { label: "Waiting on locks", value: String(lockWaiters) },
      {
        label: "Long-running transactions",
        value:
          longRunning > 0
            ? `${longRunning} (longest ${formatShortDuration(longestSeconds)})`
            : "0",
      },
    ],
    id: "connections",
    label: "Connections",
    summary,
    tone: toneFromHealthCheckStatus(activity.status),
  } satisfies HealthRowModel;
};

const statsAccessLevelLabel = (statsAccess: StatsAccessHealth) => {
  if (statsAccess.superuser) {
    return "superuser";
  }

  if (statsAccess.pgMonitorMember) {
    return "pg_monitor";
  }

  if (statsAccess.pgReadAllStatsMember) {
    return "pg_read_all_stats";
  }

  return "limited visibility";
};

const buildStatsAccessRow = (
  statsAccess: StatsAccessHealth | undefined,
  reason: string | undefined
) => {
  if (!statsAccess) {
    return unavailableRow({
      id: "stats-access",
      label: "Stats access",
      reason,
    });
  }

  const summary =
    statsAccess.summary.trim() ||
    `${statsAccess.currentUser} · ${statsAccessLevelLabel(statsAccess)}`;

  return {
    detail: [
      { label: "Connected role", value: statsAccess.currentUser || "—" },
      { label: "Superuser", value: formatYesNo(statsAccess.superuser) },
      {
        label: "pg_monitor privileges effective",
        value: formatYesNo(statsAccess.pgMonitorMember),
      },
      {
        label: "pg_read_all_stats privileges effective",
        value: formatYesNo(statsAccess.pgReadAllStatsMember),
      },
      {
        label: "pg_stat_activity readable",
        value: formatYesNo(statsAccess.canReadPgStatActivity),
      },
      {
        label: "pg_stat_database readable",
        value: formatYesNo(statsAccess.canReadPgStatDatabase),
      },
    ],
    id: "stats-access",
    label: "Stats access",
    summary,
    tone: toneFromHealthCheckStatus(statsAccess.status),
  } satisfies HealthRowModel;
};

const pgStatStatementsSummary = (pgss: PgStatStatementsHealth) => {
  if (pgss.summary.trim()) {
    return pgss.summary.trim();
  }

  if (!pgss.extensionInstalled) {
    return "Not installed";
  }

  if (!pgss.sharedPreloadConfigured) {
    return "Installed but not loaded (needs shared_preload_libraries)";
  }

  if (pgss.viewQueryable) {
    return `${pgss.trackMode || "tracking"} · ${pgss.statementCount} statements`;
  }

  return "Installed but the view is not readable";
};

const buildPgStatStatementsRow = (
  pgss: PgStatStatementsHealth | undefined,
  reason: string | undefined
) => {
  if (!pgss) {
    return unavailableRow({
      id: "pg-stat-statements",
      label: "pg_stat_statements",
      reason,
    });
  }

  const versionSuffix = pgss.extensionVersion
    ? ` (v${pgss.extensionVersion})`
    : "";

  const installedValue = pgss.extensionInstalled ? `Yes${versionSuffix}` : "No";

  const detail: HealthRowDetail[] = [
    { label: "Installed", value: installedValue },
    {
      label: "shared_preload_libraries",
      value: pgss.sharedPreloadConfigured ? "Configured" : "Not configured",
    },
    { label: "Track mode", value: pgss.trackMode || "—" },
    { label: "View queryable", value: formatYesNo(pgss.viewQueryable) },
  ];

  if (pgss.viewQueryable) {
    detail.push({
      label: "Statements tracked",
      value: String(pgss.statementCount),
    });
  }

  const resetAgo = formatTimeAgo(pgss.statsResetAt);

  if (isNonEmptyString(resetAgo)) {
    detail.push({ label: "Stats reset", value: resetAgo });
  }

  return {
    detail,
    id: "pg-stat-statements",
    label: "pg_stat_statements",
    summary: pgStatStatementsSummary(pgss),
    tone: toneFromHealthCheckStatus(pgss.status),
  } satisfies HealthRowModel;
};

export {
  buildConnectionActivityRow,
  buildPgStatStatementsRow,
  buildStatsAccessRow,
};
