import {
  CatchBoundary,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import {
  type ComponentProps,
  lazy,
  type ReactNode,
  type RefObject,
  Suspense,
  useRef,
} from "react";
import type { ChartRow } from "@/components/charts/chart-context";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getChunkLoadSessionStorage,
  isChunkLoadError,
  reloadChunkLoadErrorOnce,
} from "@/lib/chunk-load-recovery";
import { normalizeAppUiError, reportAppUiError } from "@/lib/ui-error";

type MetricChartProps = ComponentProps<typeof MetricTimeChart> & {
  reloadPage?: (() => void) | undefined;
};

function defaultReloadPage() {
  globalThis.location?.reload();
}

const DEFAULT_Y_TICK_BASE = 10;
const MIN_SERIES_FOR_LEGEND = 2;
const RESET_KEY_SEPARATOR = "\u001F";

// React.lazy caches rejected imports. Track each module independently so we
// never offer a no-op retry for a cached rejection or re-throw on rerender.
const metricTimeChartModuleFailures = new Set<Error>();
const sparklineModuleFailures = new Set<Error>();

function recordModuleFailure(failures: Set<Error>, error: unknown): never {
  const failure =
    error instanceof Error
      ? error
      : new Error("Chart module failed to load", { cause: error });
  failures.add(failure);
  throw failure;
}

function safeIsChunkLoadError(error: unknown): boolean {
  try {
    return isChunkLoadError(error);
  } catch {
    return false;
  }
}

function isChartModuleFailure(error: unknown): boolean {
  return (
    (error instanceof Error &&
      (metricTimeChartModuleFailures.has(error) ||
        sparklineModuleFailures.has(error))) ||
    safeIsChunkLoadError(error)
  );
}

// Keep the heavy chart runtime in its existing lazy chunks.
const MetricTimeChart = lazy(async () => {
  try {
    const module = await import("@/components/charts/metric-time-chart");
    return { default: module.MetricTimeChart };
  } catch (error) {
    return recordModuleFailure(metricTimeChartModuleFailures, error);
  }
});

const SparklineChart = lazy(async () => {
  try {
    const module = await import("@/components/charts/sparkline-chart");
    return { default: module.SparklineChart };
  } catch (error) {
    return recordModuleFailure(sparklineModuleFailures, error);
  }
});

function reportBoundedError(
  error: unknown,
  area: "metric-chart" | "metric-sparkline"
) {
  try {
    reportAppUiError(
      normalizeAppUiError(error, {
        area,
        source: "runtime",
      })
    );
  } catch {
    // Reporting must never escape the local chart error boundary.
  }
}

function attemptChunkLoadReload(error: unknown, reloadPage: () => void) {
  if (!safeIsChunkLoadError(error)) {
    return;
  }
  const storage = getChunkLoadSessionStorage();
  if (!storage) {
    return;
  }
  try {
    reloadChunkLoadErrorOnce({ error, reloadPage, storage });
  } catch {
    // Keep the local Reload page fallback usable if reload hooks throw.
  }
}

function reportSparklineError(error: unknown) {
  reportBoundedError(error, "metric-sparkline");
}

function serializeNumericValue(value: number | null | undefined): string {
  if (value === undefined) {
    return "u";
  }
  if (value === null) {
    return "n";
  }
  if (Number.isNaN(value)) {
    return "NaN";
  }
  return String(value);
}

function serializeRange(range: [number, number] | undefined): string {
  return range
    ? `${serializeNumericValue(range[0])},${serializeNumericValue(range[1])}`
    : "";
}

function serializeRows(data: ChartRow[], keys: string[]): string {
  return data
    .map(
      (row) =>
        `${serializeNumericValue(row.time)}:${keys
          .map((key) => serializeNumericValue(row[key]))
          .join(",")}`
    )
    .join(";");
}

function buildChartResetKey(
  props: ComponentProps<typeof MetricTimeChart>
): string {
  const seriesKeys = props.series.map((item) => item.key);
  const seriesPart = props.series
    .map(
      (item) =>
        `${item.key}:${item.label}:${item.color}:${item.dashed === true ? "1" : "0"}`
    )
    .join("|");
  const thresholdPart = (props.thresholds ?? [])
    .map(
      (item) =>
        `${serializeNumericValue(item.value)}:${item.label ?? ""}:${item.tone ?? ""}:${item.extendDomain === true ? "1" : "0"}`
    )
    .join("|");
  return [
    serializeRange(props.domain),
    serializeRange(props.yDomain),
    props.variant ?? "auto",
    props.yAxisMode ?? "gutter",
    String(props.yTickBase ?? DEFAULT_Y_TICK_BASE),
    props.showLegend === undefined ? "auto" : String(props.showLegend),
    String(props.seriesEmphasis === true),
    seriesPart,
    thresholdPart,
    serializeRows(props.data, seriesKeys),
  ].join(RESET_KEY_SEPARATOR);
}

function buildSparklineResetKey(
  props: ComponentProps<typeof SparklineChart>
): string {
  return [
    props.color,
    props.seriesKey,
    serializeRows(props.data, [props.seriesKey]),
  ].join(RESET_KEY_SEPARATOR);
}

function ChartUnavailable({
  moduleFailed,
  onReload,
  retry,
}: {
  moduleFailed: boolean;
  onReload?: (() => void) | undefined;
  retry?:
    | {
        button: RefObject<HTMLButtonElement | null>;
        reset: () => void;
      }
    | undefined;
}) {
  let action: ReactNode = null;
  if (moduleFailed) {
    action = (
      <Button
        onClick={onReload ?? defaultReloadPage}
        type="button"
        variant="outline"
      >
        Reload page
      </Button>
    );
  } else if (retry !== undefined) {
    const { button: retryButtonRef, reset } = retry;
    action = (
      <Button
        onClick={(event) => {
          const { currentTarget, detail } = event;
          const { ownerDocument } = currentTarget;
          const keyboard =
            detail === 0 && ownerDocument.activeElement === currentTarget;
          reset();
          if (keyboard) {
            // A failed retry replaces this button. Never steal focus from a sibling.
            requestAnimationFrame(() => {
              if (ownerDocument.activeElement === ownerDocument.body) {
                retryButtonRef.current?.focus({ preventScroll: true });
              }
            });
          }
        }}
        ref={retryButtonRef}
        type="button"
        variant="outline"
      >
        Retry chart
      </Button>
    );
  }
  return (
    <div
      className="flex size-full min-h-0 flex-col items-center justify-center gap-2 px-3 text-center text-sm"
      data-querylane-slot="chart-error"
      role="alert"
    >
      <p className="font-medium text-foreground">Chart unavailable</p>
      <p className="text-xs text-muted-foreground">
        {moduleFailed
          ? "Reload the page to try loading this chart again."
          : "This chart could not be displayed. Other controls are still available."}
      </p>
      {action}
    </div>
  );
}

function TrendFailure() {
  return (
    <div
      aria-label="Metric trend unavailable"
      className="flex size-full items-center justify-center text-muted-foreground"
      role="img"
    >
      <span aria-hidden="true">–</span>
    </div>
  );
}

const loadingPlot = (
  <div
    aria-hidden="true"
    className="flex min-h-0 flex-1 flex-col justify-between gap-3 p-3"
  >
    <Skeleton className="h-px w-full" />
    <Skeleton className="h-px w-full" />
    <Skeleton className="h-px w-full" />
    <div className="flex justify-between">
      <Skeleton className="h-3 w-10" />
      <Skeleton className="h-3 w-10" />
      <Skeleton className="h-3 w-10" />
    </div>
  </div>
);

function ChartLoading(props: ComponentProps<typeof MetricTimeChart>) {
  const showLegend =
    props.showLegend ?? props.series.length >= MIN_SERIES_FOR_LEGEND;
  return (
    <div
      aria-label="Loading metric chart"
      className="flex size-full min-w-0 flex-col text-xs"
      role="status"
    >
      {/* Keep interactive chart controls behind the chart-runtime boundary. */}
      {loadingPlot}
      {showLegend && props.series.length >= MIN_SERIES_FOR_LEGEND ? (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-2">
          {props.series.map((item) => (
            <div className="flex items-center gap-1.5" key={item.key}>
              <Skeleton aria-hidden="true" className="h-1 w-3.5" />
              <span className="text-xs text-muted-foreground">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Local, lazy time-series panel. The parent constrains its height. */
export function MetricChart({
  reloadPage = defaultReloadPage,
  ...chartProps
}: MetricChartProps) {
  const retryButtonRef = useRef<HTMLButtonElement>(null);
  if (metricTimeChartModuleFailures.size > 0) {
    return <ChartUnavailable moduleFailed={true} onReload={reloadPage} />;
  }
  const resetKey = buildChartResetKey(chartProps);
  const handleCatch = (error: unknown) => {
    reportBoundedError(error, "metric-chart");
    attemptChunkLoadReload(error, reloadPage);
  };
  const renderError = ({ error, reset }: ErrorComponentProps) => (
    <ChartUnavailable
      moduleFailed={isChartModuleFailure(error)}
      onReload={reloadPage}
      retry={{ button: retryButtonRef, reset }}
    />
  );
  return (
    <CatchBoundary
      errorComponent={renderError}
      getResetKey={() => resetKey}
      onCatch={handleCatch}
    >
      <Suspense fallback={<ChartLoading {...chartProps} />}>
        <MetricTimeChart {...chartProps} />
      </Suspense>
    </CatchBoundary>
  );
}

/** Local, size-stable trend glyph: no repeated live alerts or tiny controls. */
export function MetricSparkline(props: ComponentProps<typeof SparklineChart>) {
  if (sparklineModuleFailures.size > 0) {
    return <TrendFailure />;
  }
  const resetKey = buildSparklineResetKey(props);
  return (
    <CatchBoundary
      errorComponent={TrendFailure}
      getResetKey={() => resetKey}
      onCatch={reportSparklineError}
    >
      <Suspense
        fallback={
          <Skeleton
            aria-label="Loading metric trend"
            className="size-full"
            role="img"
          />
        }
      >
        <SparklineChart {...props} />
      </Suspense>
    </CatchBoundary>
  );
}
