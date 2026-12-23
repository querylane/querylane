import { MetricId } from "@/protogen/querylane/console/v1alpha1/metrics_pb";
import { OVERVIEW_METRIC_IDS } from "./tabs";
import { MS_PER_SECOND, SECONDS_PER_HOUR, toTimestampInit } from "./time";

const DATABASE_OVERVIEW_METRIC_IDS: MetricId[] = [
  MetricId.DATABASE_SIZE_BYTES,
  MetricId.DATABASE_LIVE_TUPLES,
  MetricId.DATABASE_DEAD_TUPLES,
];

/**
 * Builds the QueryMetrics request init for the instance overview: a trailing
 * `rangeHours` window ending at `anchorMs`, with a period-over-period
 * comparison over the SAME length (so the trend reads "vs the previous
 * 1h/6h/…"). `step` is left unset so the backend picks the bucket size
 * (~window/240, floored to the probe cadence). The caller quantizes `anchorMs`
 * so the request (and its query key) is stable.
 */
export const buildInstanceMetricsInput = (
  instanceName: string,
  anchorMs: number,
  rangeHours: number
) => {
  const rangeSeconds = rangeHours * SECONDS_PER_HOUR;
  const windowMs = rangeSeconds * MS_PER_SECOND;

  return {
    comparison: {
      nanos: 0,
      seconds: BigInt(rangeSeconds),
    },
    interval: {
      endTime: toTimestampInit(anchorMs),
      startTime: toTimestampInit(anchorMs - windowMs),
    },
    metrics: OVERVIEW_METRIC_IDS,
    target: instanceName,
  };
};

/**
 * Builds the QueryMetrics request feeding the database overview's stat-strip
 * sparklines: a trailing `rangeHours` window ending at `anchorMs`, no
 * comparison (the strip shows shape, not period-over-period trend).
 */
export const buildDatabaseMetricsInput = (
  databaseName: string,
  anchorMs: number,
  rangeHours: number
) => {
  const windowMs = rangeHours * SECONDS_PER_HOUR * MS_PER_SECOND;

  return {
    interval: {
      endTime: toTimestampInit(anchorMs),
      startTime: toTimestampInit(anchorMs - windowMs),
    },
    metrics: DATABASE_OVERVIEW_METRIC_IDS,
    target: databaseName,
  };
};

/**
 * Builds the QueryMetrics request for the window immediately BEFORE the one
 * `buildInstanceMetricsInput` queries — the comparison overlay's data source.
 * Same length and same anchor, so both windows share a bucket grid and the
 * overlay aligns exactly once shifted forward by the window length. No
 * `comparison`: the previous window needs no trend of its own.
 */
export const buildPreviousInstanceMetricsInput = (
  instanceName: string,
  anchorMs: number,
  rangeHours: number
) => {
  const windowMs = rangeHours * SECONDS_PER_HOUR * MS_PER_SECOND;

  return {
    interval: {
      endTime: toTimestampInit(anchorMs - windowMs),
      startTime: toTimestampInit(anchorMs - 2 * windowMs),
    },
    metrics: OVERVIEW_METRIC_IDS,
    target: instanceName,
  };
};
