import { formatBytes } from "@/lib/resources/format";
import { MetricUnit } from "@/protogen/querylane/console/v1alpha1/metrics_pb";
import { HOURS_PER_DAY, MS_PER_SECOND } from "./time";

const SECONDS_PER_MINUTE = 60;

const MINUTES_PER_HOUR = 60;

const PERCENT_MULTIPLIER = 100;

const RATIO_DECIMALS = 1;

const MAX_UNPEGGED_PERCENT = 99.9;

const MAX_UNPEGGED_DETAILED_PERCENT = 99.99;

const COMPACT_THRESHOLD = 10_000;

const BINARY_TICK_BASE = 1024;

const DECIMAL_TICK_BASE = 10;

const compactNumberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
  notation: "compact",
});

const plainNumberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
  signDisplay: "negative",
});

const SMALL_NUMBER_LIMIT = 10;

const smallNumberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
  signDisplay: "negative",
});

const detailedNumberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
  signDisplay: "negative",
});

const DETAILED_RATIO_DECIMALS = 2;

function formatCompactNumber(value: number) {
  if (!Number.isFinite(value)) {
    return "—";
  }

  if (Math.abs(Math.round(value)) >= COMPACT_THRESHOLD) {
    return compactNumberFormatter.format(value);
  }

  if (Math.abs(value) < SMALL_NUMBER_LIMIT && !Number.isInteger(value)) {
    return smallNumberFormatter.format(value);
  }

  return plainNumberFormatter.format(value);
}

/** Coarse human elapsed-time label, e.g. "8 minutes", "about 2 hours", "about 3 days". */
export function formatElapsedDuration(elapsedMs: number) {
  const totalMinutes = Math.floor(
    elapsedMs / (SECONDS_PER_MINUTE * MS_PER_SECOND)
  );

  if (totalMinutes < 1) {
    return "less than a minute";
  }

  if (totalMinutes < MINUTES_PER_HOUR) {
    return totalMinutes === 1 ? "1 minute" : `${totalMinutes} minutes`;
  }

  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);

  if (hours < HOURS_PER_DAY) {
    return hours === 1 ? "about 1 hour" : `about ${hours} hours`;
  }

  const days = Math.floor(hours / HOURS_PER_DAY);

  return days === 1 ? "about 1 day" : `about ${days} days`;
}

/**
 * The tick ladder base for a unit's y-axis: byte units tick on binary (1024)
 * boundaries so labels stay whole numbers as the formatter rolls through
 * KB/MB/GB; everything else ticks on the decimal 1-2-5 ladder. Keep this next
 * to formatMetricValue — the two must agree or axis labels grow decimals.
 */
export function metricTickBase(unit: MetricUnit) {
  return unit === MetricUnit.BYTES || unit === MetricUnit.BYTES_PER_SECOND
    ? BINARY_TICK_BASE
    : DECIMAL_TICK_BASE;
}

/** Formats a metric value for display using its unit as the hint. */
export function formatMetricValue(
  value: number | null | undefined,
  unit: MetricUnit
) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }

  switch (unit) {
    case MetricUnit.BYTES:
      return formatBytes(Math.round(value));
    case MetricUnit.BYTES_PER_SECOND:
      return `${formatBytes(Math.round(value))}/s`;
    case MetricUnit.PER_SECOND:
      return `${formatCompactNumber(value)}/s`;
    case MetricUnit.RATIO: {
      let rounded = Number(
        (value * PERCENT_MULTIPLIER).toFixed(RATIO_DECIMALS)
      );

      if (rounded >= PERCENT_MULTIPLIER && value < 1) {
        rounded = MAX_UNPEGGED_PERCENT;
      }

      return `${rounded}%`;
    }
    case MetricUnit.UNSPECIFIED:
    case MetricUnit.COUNT:
    default:
      return formatCompactNumber(value);
  }
}

/**
 * Full-precision variant for tooltips: the axis may abbreviate ("12.3K"), but
 * the reader hovering a point wants the exact number ("12,345"). Bytes keep
 * the shared byte formatting; ratios gain a second decimal.
 */
export function formatMetricValueDetailed(
  value: number | null | undefined,
  unit: MetricUnit
) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }

  switch (unit) {
    case MetricUnit.BYTES:
      return formatBytes(Math.round(value));
    case MetricUnit.BYTES_PER_SECOND:
      return `${formatBytes(Math.round(value))}/s`;
    case MetricUnit.PER_SECOND:
      return `${detailedNumberFormatter.format(value)}/s`;
    case MetricUnit.RATIO: {
      let rounded = Number(
        (value * PERCENT_MULTIPLIER).toFixed(DETAILED_RATIO_DECIMALS)
      );

      if (rounded >= PERCENT_MULTIPLIER && value < 1) {
        rounded = MAX_UNPEGGED_DETAILED_PERCENT;
      }

      return `${rounded}%`;
    }
    case MetricUnit.UNSPECIFIED:
    case MetricUnit.COUNT:
    default:
      return detailedNumberFormatter.format(value);
  }
}
