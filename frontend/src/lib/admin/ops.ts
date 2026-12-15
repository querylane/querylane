import { create } from "@bufbuild/protobuf";
import { TimestampSchema, timestampDate } from "@bufbuild/protobuf/wkt";
import { formatDistanceToNow } from "date-fns";
import type { AdminRunnerExecution } from "@/protogen/querylane/console/v1alpha1/admin_pb";

const SHORT_REPLICA_ID_LENGTH = 7;

export type JobExecutionStatus = "error" | "ok" | "pending" | "running";

/**
 * At-a-glance row status for the job queue. A held lease means a run is in
 * flight right now; otherwise the last finished run decides: an error beats
 * an older success, a success means healthy, neither means the runner has
 * not completed a run for this target yet.
 */
export const deriveJobExecutionStatus = (
  execution: Pick<
    AdminRunnerExecution,
    "lastError" | "lastSuccessAt" | "leaseHeld"
  >
) => {
  if (execution.leaseHeld) {
    return "running";
  }

  if (execution.lastError) {
    return "error";
  }

  if (execution.lastSuccessAt) {
    return "ok";
  }

  return "pending";
};

export const shortReplicaId = (replicaId: string) => {
  if (replicaId.length <= SHORT_REPLICA_ID_LENGTH) {
    return replicaId;
  }

  return replicaId.slice(-SHORT_REPLICA_ID_LENGTH);
};

export const formatRelativeTimestamp = (
  timestamp: { seconds?: bigint; nanos?: number } | null | undefined
) => {
  if (!timestamp) {
    return "—";
  }

  try {
    return formatDistanceToNow(
      timestampDate(
        create(TimestampSchema, {
          nanos: timestamp.nanos ?? 0,
          seconds: timestamp.seconds ?? 0n,
        })
      ),
      { addSuffix: true }
    );
  } catch {
    return "—";
  }
};
