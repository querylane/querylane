import { partialErrorMetadata } from "@/components/console-pages/layout/partial-error-metadata";
import { isOneOf } from "@/lib/value-guards";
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

const isHealthCheckKey = (value: string | undefined): value is HealthCheckKey =>
  isOneOf(HEALTH_CHECK_KEYS, value);

const getHealthCheckPartialReasons = (partialErrors: Status[] | undefined) => {
  const reasons: HealthCheckPartialReasons = {};

  const errors = partialErrors ?? [];

  for (const partialError of errors) {
    for (const detail of partialError.details) {
      const { check } = partialErrorMetadata(detail);

      if (isHealthCheckKey(check)) {
        reasons[check] = partialError.message || "Check unavailable";
      }
    }
  }

  return reasons;
};

const HEALTH_CHECK_TONES: Partial<Record<HealthCheckStatus, HealthRowTone>> = {
  [HealthCheckStatus.OK]: "ok",
  [HealthCheckStatus.WARNING]: "warning",
  [HealthCheckStatus.ERROR]: "error",
};

const toneFromHealthCheckStatus = (status: HealthCheckStatus) =>
  HEALTH_CHECK_TONES[status] ?? "muted";

export type { HealthRowDetail, HealthRowModel, HealthRowTone };

export { getHealthCheckPartialReasons, toneFromHealthCheckStatus };
