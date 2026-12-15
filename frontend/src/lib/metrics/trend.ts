import type {
  MetricSeries,
  TrendDelta,
} from "@/protogen/querylane/console/v1alpha1/metrics_pb";

const TREND_DECIMALS = 1;

type TrendDirection = "up" | "down" | "flat";

export interface FormattedTrend {
  direction: TrendDirection;
  /** Signed percent label, e.g. "+62%". */
  label: string;
}

/**
 * The representative scalar for a stat tile: the server's delta.current_value
 * when present and finite, otherwise the last non-gap point.
 */
export const representativeValue = (series: MetricSeries | undefined) => {
  if (!series) {
    return null;
  }

  const current = series.delta?.currentValue;

  if (current !== undefined && Number.isFinite(current)) {
    return current;
  }

  for (let index = series.points?.values.length ?? 0; index > 0; index -= 1) {
    const value = series.points?.values[index - 1];

    if (value !== undefined && Number.isFinite(value)) {
      return value;
    }
  }

  return null;
};

/**
 * Formats a TrendDelta for a stat tile, or null when it should be suppressed
 * (no previous window, or a non-finite percent change).
 */
export const formatTrend = (delta: TrendDelta | undefined) => {
  if (
    !(delta?.previousAvailable === true && Number.isFinite(delta.percentChange))
  ) {
    return null;
  }

  const rounded = Number(delta.percentChange.toFixed(TREND_DECIMALS));
  const sign = rounded > 0 ? "+" : "";
  let direction: TrendDirection = "flat";

  if (rounded > 0) {
    direction = "up";
  } else if (rounded < 0) {
    direction = "down";
  }

  return {
    direction,
    label: `${sign}${rounded}%`,
  } satisfies FormattedTrend | null;
};
