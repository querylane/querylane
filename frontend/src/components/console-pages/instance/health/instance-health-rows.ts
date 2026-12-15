import {
  buildConnectionActivityRow,
  buildPgStatStatementsRow,
  buildStatsAccessRow,
} from "@/components/console-pages/instance/health/activity-access-rows";
import type { HealthRowModel } from "@/components/console-pages/instance/health/health-status";
import { getHealthCheckPartialReasons } from "@/components/console-pages/instance/health/health-status";
import {
  buildAutovacuumRow,
  buildLockStatisticsRow,
} from "@/components/console-pages/instance/health/maintenance-rows";
import { buildReplicationRow } from "@/components/console-pages/instance/health/replication-row";
import type { Status } from "@/protogen/google/rpc/status_pb";
import type {
  InstanceHealth,
  ServerInfo_ReplicationRole,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

const buildLiveHealthRows = (
  health: InstanceHealth | undefined,
  partialErrors: Status[] | undefined,
  serverReplicationRole?: ServerInfo_ReplicationRole
) => {
  const reasons = getHealthCheckPartialReasons(partialErrors);

  return [
    buildConnectionActivityRow(
      health?.connectionActivity,
      reasons.connection_activity
    ),
    buildReplicationRow(
      health?.replication,
      reasons.replication,
      serverReplicationRole
    ),
    buildStatsAccessRow(health?.statsAccess, reasons.stats_access),
    buildPgStatStatementsRow(
      health?.pgStatStatements,
      reasons.pg_stat_statements
    ),
    buildAutovacuumRow(health?.autovacuum, reasons.autovacuum),
    ...(health?.lockStatistics
      ? [buildLockStatisticsRow(health.lockStatistics, reasons.lock_statistics)]
      : []),
  ] satisfies HealthRowModel[];
};

export { buildLiveHealthRows };
