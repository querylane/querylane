import type { ChartRow } from "@/components/charts/chart-context";
import type {
  MetricSeries,
  QueryMetricsResponse,
} from "@/protogen/querylane/console/v1alpha1/metrics_pb";
import type { MetricPoint } from "./series";
import { decodePoints } from "./series";
import { timestampToMs } from "./time";

const NASCENT_MIN_POINTS = 3;

const MIN_RENDERABLE_ROWS = 2;

const finiteSeriesStats = (series: MetricSeries) => {
  let finiteCount = 0;
  let firstMs: number | null = null;

  for (const point of decodePoints(series.points)) {
    if (point.value === null) {
      continue;
    }

    finiteCount += 1;

    firstMs = firstMs === null ? point.time : Math.min(firstMs, point.time);
  }

  return { finiteCount, firstMs } satisfies {
    finiteCount: number;
    firstMs: number | null;
  };
};

const finiteSampleStats = (response: QueryMetricsResponse | undefined) => {
  let firstMs: number | null = null;
  let maxFinitePoints = 0;

  const metricSeries = response?.series ?? [];

  for (const series of metricSeries) {
    const seriesStats = finiteSeriesStats(series);

    if (seriesStats.firstMs !== null) {
      firstMs =
        firstMs === null
          ? seriesStats.firstMs
          : Math.min(firstMs, seriesStats.firstMs);
    }

    maxFinitePoints = Math.max(maxFinitePoints, seriesStats.finiteCount);
  }

  return { firstMs, maxFinitePoints } satisfies {
    firstMs: number | null;
    maxFinitePoints: number;
  };
};

/** How much of the requested window a QueryMetrics response actually covers. */
export interface MetricsCoverage {
  /** Finite points on the best-covered series (drives the collecting hint). */
  finitePointCount: number;
  /** Epoch ms of the earliest finite sample across all series, if any. */
  firstSampleMs: number | null;
  /** True when no series yet has enough points to draw an honest chart. */
  nascent: boolean;
  /** End of the queried window in epoch ms (a near-"now" anchor), if known. */
  windowEndMs: number | null;
}

/**
 * Classifies a QueryMetrics response's coverage, so the overview panel can swap
 * an undrawable just-connected chart for one deliberate "collecting metrics"
 * state. Nascent means "not yet drawable": the best-covered series has fewer
 * than NASCENT_MIN_POINTS finite points. The window length is irrelevant — the
 * chart auto-fits its actual span — so this holds across every range option.
 */
export const assessMetricsCoverage = (
  response: QueryMetricsResponse | undefined
) => {
  const interval = response?.interval;

  const windowEndMs = interval?.endTime
    ? timestampToMs(interval.endTime)
    : null;

  const { firstMs, maxFinitePoints } = finiteSampleStats(response);

  return {
    finitePointCount: maxFinitePoints,
    firstSampleMs: firstMs,
    nascent: maxFinitePoints < NASCENT_MIN_POINTS,
    windowEndMs,
  } satisfies MetricsCoverage;
};

/**
 * How many more finite samples the best-covered series needs before its chart
 * can draw (never negative). Drives the collecting state's concrete hint.
 */
export const samplesUntilChart = (coverage: MetricsCoverage) =>
  Math.max(0, NASCENT_MIN_POINTS - coverage.finitePointCount);

/**
 * True when merged chart rows contain at least two timestamps carrying a
 * finite value — the minimum for a time chart to draw an actual line. Below
 * that, a lone point on a dataMin→dataMax axis renders as a degenerate blob,
 * so callers should fall back to an empty state instead.
 */
export const hasRenderableSpan = (rows: ChartRow[]) => {
  let finiteRows = 0;

  for (const row of rows) {
    const hasFiniteValue = Object.entries(row).some(
      ([key, value]) =>
        key !== "time" && typeof value === "number" && Number.isFinite(value)
    );

    if (!hasFiniteValue) {
      continue;
    }

    finiteRows += 1;

    if (finiteRows >= MIN_RENDERABLE_ROWS) {
      return true;
    }
  }

  return false;
};

/**
 * True when a decoded series has enough finite points to draw a line — the
 * comparison overlay is omitted entirely below this, so an empty previous
 * window never leaves a phantom legend entry.
 */
export const hasDrawablePoints = (points: MetricPoint[]) => {
  let finiteCount = 0;

  for (const point of points) {
    if (point.value === null) {
      continue;
    }

    finiteCount += 1;

    if (finiteCount >= MIN_RENDERABLE_ROWS) {
      return true;
    }
  }

  return false;
};
