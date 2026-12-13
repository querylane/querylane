import type { ChartRow } from "@/components/charts/chart-context";
import type {
  MetricId,
  MetricSeries,
  Points,
  QueryMetricsResponse,
} from "@/protogen/querylane/console/v1alpha1/metrics_pb";
import { durationToMs, timestampToMs } from "./time";

/** A single decoded point on a metric series; value is null for a gap (NaN). */
export interface MetricPoint {
  /** Milliseconds since epoch. */
  time: number;
  /** The bucket value, or null when the bucket had no samples. */
  value: number | null;
}

/**
 * Expands a columnar Points message into `{time, value}` pairs on the implicit
 * `start_time + i*step` grid. NaN buckets become null so charts break the line.
 */
export function decodePoints(points: Points | undefined) {
  if (!points) {
    return [] satisfies MetricPoint[];
  }

  const startMs = timestampToMs(points.startTime);
  const stepMs = durationToMs(points.step);

  return points.values.map((value, index) => ({
    time: startMs + index * stepMs,
    value: Number.isNaN(value) ? null : value,
  }));
}

/**
 * Merges several decoded series onto one timestamp axis, so a multi-line tab
 * (e.g. I/O read + write) renders on a shared x-axis. Series that share a grid
 * align exactly; gaps stay null.
 */
export function mergeSeriesData(
  series: {
    key: string;
    points: MetricPoint[];
  }[]
) {
  const rowsByTime = new Map<number, ChartRow>();

  for (const { key, points } of series) {
    for (const point of points) {
      const existing = rowsByTime.get(point.time);

      if (existing) {
        existing[key] = point.value;
      } else {
        rowsByTime.set(point.time, { time: point.time, [key]: point.value });
      }
    }
  }

  return [...rowsByTime.values()].toSorted(
    (left, right) => left.time - right.time
  );
}

/** Indexes a response's series by metric id for direct tab lookup. */
export function seriesByMetric(response: QueryMetricsResponse | undefined) {
  const byMetric = new Map<MetricId, MetricSeries>();
  const metricSeries = response?.series ?? [];

  for (const series of metricSeries) {
    byMetric.set(series.metric, series);
  }

  return byMetric;
}

/** A series' finite values in order, gaps dropped: the input of a stat-tile sparkline. */
export function sparklineValues(series: MetricSeries | undefined) {
  return (series?.points?.values ?? []).filter((value) =>
    Number.isFinite(value)
  );
}

/**
 * Shifts decoded points forward in time so a previous-period series overlays
 * the current window ("this time last period"). Gaps stay gaps.
 */
export function shiftMetricPoints(points: MetricPoint[], offsetMs: number) {
  return points.map((point) => ({
    time: point.time + offsetMs,
    value: point.value,
  }));
}
