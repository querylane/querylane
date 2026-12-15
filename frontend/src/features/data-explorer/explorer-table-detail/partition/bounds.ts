import { isNonEmptyString } from "@/lib/value-guards";
import type { TablePartition } from "@/protogen/querylane/console/v1alpha1/table_pb";

type PartitionBoundKind = "default" | "hash" | "list" | "other" | "range";

const RANGE_BOUNDS_PATTERN =
  /FROM \('(?<capture1>\d{4}-\d{2}-\d{2})[^']*'\) TO \('(?<capture2>\d{4}-\d{2}-\d{2})[^']*'\)/iu;

const FOR_VALUES_PREFIX_PATTERN = /^FOR VALUES\s+/iu;

const partitionBoundKind = (partition: TablePartition) => {
  const bound = partition.partitionBound.trim().toUpperCase();

  if (bound === "DEFAULT" || bound.includes(" DEFAULT")) {
    return "default";
  }

  if (bound.startsWith("FOR VALUES FROM")) {
    return "range";
  }

  if (bound.startsWith("FOR VALUES IN")) {
    return "list";
  }

  if (bound.startsWith("FOR VALUES WITH")) {
    return "hash";
  }

  return "other";
};

const rangeBoundDayLabels = (partitionBound: string) => {
  const bounds = RANGE_BOUNDS_PATTERN.exec(partitionBound);
  const start = bounds?.[1];
  const end = bounds?.[2];

  return isNonEmptyString(start) && typeof end === "string" && end.length > 0
    ? ({ end, start } satisfies { end: string; start: string } | undefined)
    : undefined;
};

const partitionBoundLabel = (
  partitionBound: string,
  kind: PartitionBoundKind
) => {
  if (kind === "default") {
    return "DEFAULT — catches rows outside every range";
  }

  if (kind === "range") {
    const bounds = rangeBoundDayLabels(partitionBound);

    if (bounds) {
      return `${bounds.start} → ${bounds.end}`;
    }
  }

  const withoutPrefix = partitionBound.replace(FOR_VALUES_PREFIX_PATTERN, "");

  return withoutPrefix || "—";
};

const rangeBoundDates = (partitionBound: string) => {
  const bounds = rangeBoundDayLabels(partitionBound);

  const start = bounds ? Date.parse(`${bounds.start}T00:00:00Z`) : Number.NaN;
  const end = bounds ? Date.parse(`${bounds.end}T00:00:00Z`) : Number.NaN;

  return Number.isFinite(start) && Number.isFinite(end) && end > start
    ? { end, start }
    : undefined;
};

const utcDay = (value: Date) =>
  Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());

const isDateInsideRange = (partitionBound: string, currentDate: Date) => {
  const bounds = rangeBoundDates(partitionBound);

  if (!bounds) {
    return false;
  }

  const current = utcDay(currentDate);

  return current >= bounds.start && current < bounds.end;
};

export type { PartitionBoundKind };

export { isDateInsideRange, partitionBoundKind, partitionBoundLabel };
