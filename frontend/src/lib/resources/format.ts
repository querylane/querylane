import { create } from "@bufbuild/protobuf";
import { TimestampSchema, timestampDate } from "@bufbuild/protobuf/wkt";

const byteFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
});

const timestampFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

const BYTE_DECIMAL_SCALE = 10;

const BYTES_PER_KIBIBYTE = 1024;

const toTimestamp = (value: { seconds?: bigint; nanos?: number }) =>
  create(TimestampSchema, {
    nanos: value.nanos ?? 0,
    seconds: value.seconds ?? 0n,
  });

const byteUnitLabel = (units: readonly string[], index: number) => {
  const unit = units[index];

  if (unit === undefined) {
    throw new RangeError("Invalid byte unit index");
  }

  return unit;
};

const padTime = (value: number) => String(value).padStart(2, "0");

export const formatBytes = (
  sizeBytes: bigint | number | string | null | undefined
) => {
  if (
    sizeBytes === null ||
    sizeBytes === undefined ||
    (typeof sizeBytes === "string" && sizeBytes.trim() === "")
  ) {
    return "—";
  }

  const numeric = Number(sizeBytes);

  if (!Number.isFinite(numeric) || numeric < 0) {
    return "—";
  }

  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  let unitIndex = 0;
  let value = numeric;

  while (value >= BYTES_PER_KIBIBYTE && unitIndex < units.length - 1) {
    value /= BYTES_PER_KIBIBYTE;

    unitIndex += 1;
  }

  let rounded =
    unitIndex === 0
      ? Math.round(value)
      : Math.round(value * BYTE_DECIMAL_SCALE) / BYTE_DECIMAL_SCALE;

  if (rounded >= BYTES_PER_KIBIBYTE && unitIndex < units.length - 1) {
    rounded /= BYTES_PER_KIBIBYTE;

    unitIndex += 1;
  }

  return `${byteFormatter.format(rounded)} ${byteUnitLabel(units, unitIndex)}`;
};

export const normalizeEstimatedRowCount = (
  value: bigint | number | string | null | undefined
) => {
  if (value === null || value === undefined) {
    return 0;
  }

  const numeric = Number(value);

  if (!Number.isFinite(numeric) || numeric < 0) {
    return 0;
  }

  return numeric;
};

export const formatTimestampLabel = (
  timestamp: { seconds?: bigint; nanos?: number } | null | undefined
) => {
  if (!timestamp) {
    return "—";
  }

  try {
    return timestampFormatter.format(timestampDate(toTimestamp(timestamp)));
  } catch {
    return "—";
  }
};

export const formatUptime = (
  startedAt: { seconds?: bigint; nanos?: number } | null | undefined
) => {
  if (!startedAt) {
    return "—";
  }

  try {
    const start = timestampDate(toTimestamp(startedAt));
    const diffMs = Date.now() - start.getTime();

    if (diffMs < 0) {
      return "—";
    }

    const MsPerSecond = 1000;
    const SecondsPerDay = 86_400;
    const SecondsPerHour = 3600;
    const SecondsPerMinute = 60;

    const totalSeconds = Math.floor(diffMs / MsPerSecond);
    const days = Math.floor(totalSeconds / SecondsPerDay);
    const hours = Math.floor((totalSeconds % SecondsPerDay) / SecondsPerHour);

    const minutes = Math.floor(
      (totalSeconds % SecondsPerHour) / SecondsPerMinute
    );

    const seconds = totalSeconds % SecondsPerMinute;

    if (days > 0) {
      return `${days}d ${padTime(hours)}:${padTime(minutes)}:${padTime(seconds)}`;
    }

    if (hours > 0) {
      return `${hours}h ${padTime(minutes)}m`;
    }

    return `${minutes}m ${padTime(seconds)}s`;
  } catch {
    return "—";
  }
};
