import {
  formatShortDuration,
  formatYesNo,
} from "@/components/console-pages/instance/health/health-formatters";
import type {
  HealthRowDetail,
  HealthRowModel,
} from "@/components/console-pages/instance/health/health-status";
import { toneFromHealthCheckStatus } from "@/components/console-pages/instance/health/health-status";
import { observationAvailabilityLabel } from "@/components/console-pages/instance/health/pg19-observation";
import { unavailableRow } from "@/components/console-pages/instance/health/unavailable-row";
import { formatReplicationRole } from "@/lib/protobuf-enums";
import { formatBytes } from "@/lib/resources/format";
import type {
  RecoveryHealth,
  ReplicationHealth,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import {
  HealthCheckStatus,
  ServerInfo_ReplicationRole,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { ObservationAvailability } from "@/protogen/querylane/console/v1alpha1/observation_pb";

const resolveReportedReplicationRole = (
  healthRole: ServerInfo_ReplicationRole,
  serverRole: ServerInfo_ReplicationRole | undefined
) =>
  serverRole === undefined ||
  serverRole === ServerInfo_ReplicationRole.UNSPECIFIED
    ? healthRole
    : serverRole;

const recoveryNeedsAttention = (recovery: RecoveryHealth | undefined) => {
  if (
    !recovery ||
    recovery.availability !== ObservationAvailability.AVAILABLE
  ) {
    return false;
  }

  return (
    recovery.pauseState === "paused" ||
    recovery.pauseState === "pause requested" ||
    recovery.promotionTriggered
  );
};

const recoveryDetails = (recovery: RecoveryHealth | undefined) => {
  const detail: HealthRowDetail[] = [
    {
      label: "Recovery",
      value: observationAvailabilityLabel(
        recovery?.availability ?? ObservationAvailability.UNSPECIFIED
      ),
    },
  ];

  if (
    !recovery ||
    recovery.availability !== ObservationAvailability.AVAILABLE
  ) {
    return detail;
  }

  return [
    ...detail,
    { label: "Recovery pause state", value: recovery.pauseState || "Unknown" },
    {
      label: "Promotion triggered",
      value: formatYesNo(recovery.promotionTriggered),
    },
    { label: "Replay end LSN", value: recovery.replayEndLsn || "Unknown" },
    {
      label: "Replay timeline",
      value:
        recovery.replayTimeline > 0
          ? String(recovery.replayTimeline)
          : "Unknown",
    },
  ] satisfies HealthRowDetail[];
};

const primaryReplicationDetails = (replication: ReplicationHealth) =>
  [
    {
      label: "Attached replicas",
      value: replication.statisticsVisible
        ? String(replication.attachedReplicas)
        : "Unknown",
    },
    {
      label: "Streaming replicas",
      value: replication.statisticsVisible
        ? String(replication.streamingReplicas)
        : "Unknown",
    },
    {
      label: "Synchronous replicas",
      value: replication.statisticsVisible
        ? String(replication.synchronousReplicas)
        : "Unknown",
    },
    {
      label: "Max replication lag",
      value: replication.statisticsVisible
        ? formatBytes(replication.maxReplicationLagBytes)
        : "Unknown",
    },
  ] satisfies HealthRowDetail[];

const replicaReplicationDetails = (replication: ReplicationHealth) =>
  [
    {
      label: "WAL receiver",
      value: replication.walReceiverActive ? "Active" : "Not active",
    },
    {
      label: "Last transaction replay age",
      value: replication.replayLagKnown
        ? formatShortDuration(Number(replication.replayLagSeconds))
        : "Unknown",
    },
  ] satisfies HealthRowDetail[];

const replicationSummary = (
  replication: ReplicationHealth,
  role: ServerInfo_ReplicationRole
) => {
  const roleLabel = formatReplicationRole(role);

  if (role !== replication.role) {
    return `Health check reports ${formatReplicationRole(replication.role)}. Server info reports ${roleLabel}.`;
  }

  let summary = `${roleLabel} · detailed replication statistics unavailable`;

  if (replication.statisticsVisible) {
    summary =
      replication.summary.trim() ||
      `${roleLabel} · ${replication.streamingReplicas} streaming`;
  }

  const { recovery } = replication;

  if (recovery && recoveryNeedsAttention(recovery)) {
    summary += recovery.promotionTriggered
      ? " · promotion triggered"
      : ` · recovery ${recovery.pauseState}`;
  }

  return summary;
};

const replicationTone = (
  replication: ReplicationHealth,
  rolesDisagree: boolean
) => {
  if (replication.status === HealthCheckStatus.ERROR) {
    return "error";
  }

  if (rolesDisagree || recoveryNeedsAttention(replication.recovery)) {
    return "warning";
  }

  return replication.statisticsVisible
    ? toneFromHealthCheckStatus(replication.status)
    : "muted";
};

const buildReplicationRow = (
  replication: ReplicationHealth | undefined,
  reason: string | undefined,
  serverReplicationRole: ServerInfo_ReplicationRole | undefined
) => {
  if (!replication) {
    return unavailableRow({ id: "replication", label: "Replication", reason });
  }

  const role = resolveReportedReplicationRole(
    replication.role,
    serverReplicationRole
  );

  const roleDetails =
    role === ServerInfo_ReplicationRole.REPLICA
      ? replicaReplicationDetails(replication)
      : primaryReplicationDetails(replication);

  return {
    detail: [
      { label: "Role", value: formatReplicationRole(role) },
      ...roleDetails,
      ...recoveryDetails(replication.recovery),
    ],
    id: "replication",
    label: "Replication",
    summary: replicationSummary(replication, role),
    tone: replicationTone(replication, role !== replication.role),
  } satisfies HealthRowModel;
};

export { buildReplicationRow };
