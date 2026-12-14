import { type ComponentProps, lazy, Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";

// Keep the chart runtime out of the initial bundle by splitting the
// chart internals into their own lazily loaded chunks.
const MetricTimeChart = lazy(async () => {
  const module = await import("@/components/charts/metric-time-chart");
  return { default: module.MetricTimeChart };
});

const SparklineChart = lazy(async () => {
  const module = await import("@/components/charts/sparkline-chart");
  return { default: module.SparklineChart };
});

/**
 * Lazy boundary around the full time-series chart. Fills its parent, so the
 * parent must constrain the height (e.g. `h-72`).
 */
export function MetricChart(props: ComponentProps<typeof MetricTimeChart>) {
  return (
    <Suspense fallback={<Skeleton className="size-full" />}>
      <MetricTimeChart {...props} />
    </Suspense>
  );
}

/**
 * Lazy boundary around the sparkline glyph. Fills its parent, so the parent
 * must constrain the size (e.g. `h-8 w-24`).
 */
export function MetricSparkline(props: ComponentProps<typeof SparklineChart>) {
  return (
    <Suspense fallback={<Skeleton className="size-full" />}>
      <SparklineChart {...props} />
    </Suspense>
  );
}
