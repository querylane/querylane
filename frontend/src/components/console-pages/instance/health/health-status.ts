import { anyUnpack } from "@bufbuild/protobuf/wkt";
import { ErrorInfoSchema } from "@/protogen/google/rpc/error_details_pb";
import type { Status } from "@/protogen/google/rpc/status_pb";
import { HealthCheckStatus } from "@/protogen/querylane/console/v1alpha1/instance_pb";

type HealthRowTone = "error" | "muted" | "ok" | "warning";

interface HealthRowDetail {
  label: string;
  value: string;
}

interface HealthRowModel {
  detail: HealthRowDetail[];
  id: string;
  label: string;
  summary: string;
  tone: HealthRowTone;
}

const HEALTH_CHECK_KEYS = [
  "connection_activity",
  "replication",
  "stats_access",
  "pg_stat_statements",
  "autovacuum",
  "lock_statistics",
] as const;

type HealthCheckKey = (typeof HEALTH_CHECK_KEYS)[number];

type HealthCheckPartialReasons = Partial<Record<HealthCheckKey, string>>;

function isHealthCheckKey(value: string | undefined): value is HealthCheckKey {
  return HEALTH_CHECK_KEYS.some((key) => key === value);
}

function getHealthCheckKeyFromDetail(detail: Status["details"][number]) {
  try {
    const errorInfo = anyUnpack(detail, ErrorInfoSchema);
    const check = errorInfo?.metadata["check"];

    return isHealthCheckKey(check) ? check : undefined;
  } catch {
    return undefined;
  }
}

function getHealthCheckPartialReasons(partialErrors: Status[] | undefined) {
  const reasons: HealthCheckPartialReasons = {};

  const errors = partialErrors ?? [];

  for (const partialError of errors) {
    for (const detail of partialError.details) {
      const check = getHealthCheckKeyFromDetail(detail);

      if (check) {
        reasons[check] = partialError.message || "Check unavailable";
      }
    }
  }

  return reasons;
}

function toneFromHealthCheckStatus(status: HealthCheckStatus) {
  switch (status) {
    case HealthCheckStatus.OK:
      return "ok";
    case HealthCheckStatus.WARNING:
      return "warning";
    case HealthCheckStatus.ERROR:
      return "error";
    case HealthCheckStatus.UNSPECIFIED:
    case HealthCheckStatus.UNKNOWN:
    case HealthCheckStatus.NOT_APPLICABLE:
    default:
      return "muted";
  }
}

export type { HealthRowDetail, HealthRowModel, HealthRowTone };

export { getHealthCheckPartialReasons, toneFromHealthCheckStatus };
