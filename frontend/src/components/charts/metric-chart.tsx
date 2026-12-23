import type { ComponentProps } from "react";
import { lazy, Suspense } from "react";
import { Skeleton } from "@/components/ui/feedback/skeleton";

const MetricTimeChart = lazy(async () => {
  const loaded = await import("@/components/charts/metric-time-chart");

  return {
    default: loaded.MetricTimeChart,
  };
});

const SparklineChart = lazy(async () => {
  const loaded = await import("@/components/charts/sparkline-chart");

  return {
    default: loaded.SparklineChart,
  };
});

/**
 * Lazy boundary around the full time-series chart. Fills its parent, so the
 * parent must constrain the height (e.g. `h-72`).
 */
export const MetricChart = (props: ComponentProps<typeof MetricTimeChart>) => (
  <Suspense fallback={<Skeleton className="size-full" />}>
    <MetricTimeChart {...props} />
  </Suspense>
);

/**
 * Lazy boundary around the sparkline glyph. Fills its parent, so the parent
 * must constrain the size (e.g. `h-8 w-24`).
 */
export const MetricSparkline = (
  props: ComponentProps<typeof SparklineChart>
) => (
  <Suspense fallback={<Skeleton className="size-full" />}>
    <SparklineChart {...props} />
  </Suspense>
);
