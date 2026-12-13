import { HOURS_PER_DAY, MS_PER_SECOND, SECONDS_PER_HOUR } from "./time";

const DAYS_PER_WEEK = 7;

/** A selectable overview time range: a trailing window and its trend baseline. */
export interface MetricRange {
  /** Trailing window length in hours; also the period-over-period comparison. */
  hours: number;
  /** Stable key for the range control. */
  key: string;
  /** Compact label for the control and trend suffix, e.g. "1h". */
  shortLabel: string;
}

/**
 * The default overview range: a live ~1h window. Short enough that the auto
 * step (~window/240) keeps buckets small, so charts populate within a couple
 * of minutes of connecting and the panel feels live. Users opt into longer
 * ranges explicitly.
 */
export const DEFAULT_METRIC_RANGE: MetricRange = {
  hours: 1,
  key: "1h",
  shortLabel: "1h",
};

/** The overview range options, shortest first. */
export const METRIC_RANGES: MetricRange[] = [
  DEFAULT_METRIC_RANGE,
  { hours: 6, key: "6h", shortLabel: "6h" },
  { hours: HOURS_PER_DAY, key: "24h", shortLabel: "24h" },
  { hours: HOURS_PER_DAY * DAYS_PER_WEEK, key: "7d", shortLabel: "7d" },
];

/** Resolves a range by its window hours, falling back to the default. */
export function metricRangeByHours(hours: number) {
  return (
    METRIC_RANGES.find((range) => range.hours === hours) ?? DEFAULT_METRIC_RANGE
  );
}

/**
 * The caption shown in place of a trend when the previous period has no data
 * yet, e.g. "no 1h comparison yet" — honest about which window is missing.
 */
export function noComparisonCaption(range: MetricRange) {
  return `no ${range.shortLabel} comparison yet`;
}

/** The window length in ms for a range, i.e. the comparison overlay's shift. */
export function metricRangeWindowMs(range: MetricRange) {
  return range.hours * SECONDS_PER_HOUR * MS_PER_SECOND;
}
