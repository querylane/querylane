import { Activity, ChartNoAxesColumn, Clock } from "lucide-react";
import type {
  ChartSeries,
  ChartThreshold,
} from "@/components/charts/chart-context";
import { ChartRangePicker } from "@/components/charts/chart-range-picker";
import { MetricChart } from "@/components/charts/metric-chart";
import {
  DeltaChip,
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
} from "@/components/console-pages/overview-kit";
import type { DeltaPolarity } from "@/components/console-pages/overview-kit-classes";
import { EmptyState } from "@/components/empty-state";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/querylane-ui/tabs";
import {
  assessMetricsCoverage,
  CHART_COLORS,
  decodePoints,
  formatElapsedDuration,
  formatMetricValue,
  formatMetricValueDetailed,
  formatTrend,
  hasDrawablePoints,
  hasRenderableSpan,
  METRIC_RANGES,
  METRIC_TABS,
  type MetricPoint,
  type MetricRange,
  type MetricsCoverage,
  type MetricTab,
  type MetricTabSeries,
  mergeSeriesData,
  metricRangeWindowMs,
  metricTickBase,
  noComparisonCaption,
  representativeValue,
  samplesUntilChart,
  seriesByMetric,
  shiftMetricPoints,
} from "@/lib/metrics";
import {
  type MetricSeries,
  MetricUnit,
  type QueryMetricsResponse,
} from "@/protogen/querylane/console/v1alpha1/metrics_pb";

interface InstanceMetricsPanelProps {
  className?: string;
  /**
   * The server's max_connections; drawn as a critical threshold line on the
   * connections chart once the series climbs into its neighborhood. While
   * headroom is large the line is omitted entirely so it cannot flatten the
   * data (see connectionsThresholds).
   */
  connectionsLimit?: number | undefined;
  /** True when the metrics query failed and there is no data to show. */
  isError: boolean;
  isPending: boolean;
  /** True while a range switch still shows the previous window's data. */
  isRefreshing: boolean;
  /** Probe failures for metrics this card owns (connections, cache hit). */
  notices?: string[] | undefined;
  onRangeChange: (rangeHours: number) => void;
  /**
   * The window immediately before `response`'s, drawn as a dashed muted
   * overlay ("this time last period") on single-series tabs.
   */
  previousResponse?: QueryMetricsResponse | undefined;
  /** The active window; owned by the parent so its metrics query can refetch. */
  range: MetricRange;
  response: QueryMetricsResponse | undefined;
}

function RangeControl({
  onRangeChange,
  range,
}: {
  onRangeChange: (rangeHours: number) => void;
  range: MetricRange;
}) {
  // A clock icon frames the segmented picker as a trailing time window (the
  // Grafana/Datadog convention).
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <Clock aria-hidden="true" className="size-3.5" />
      <ChartRangePicker
        onRangeChange={onRangeChange}
        options={METRIC_RANGES}
        range={range}
      />
    </span>
  );
}

function PanelHeader({
  note,
  range,
  onRangeChange,
}: {
  /** Panel-wide caption, e.g. "no 1h comparison yet" said once. */
  note?: string | undefined;
  range: MetricRange;
  onRangeChange: (rangeHours: number) => void;
}) {
  return (
    <OverviewCardHeader
      action={<RangeControl onRangeChange={onRangeChange} range={range} />}
      icon={Activity}
      meta={note}
      title="Metrics"
    />
  );
}

/** Whether a rise is good news for this metric (drives the chip colour). */
const TAB_POLARITY: Record<string, DeltaPolarity> = {
  "cache-hit": "higher-is-better",
};

function TabTrigger({
  limit,
  tab,
  series,
  range,
}: {
  /** A hard ceiling shown beside the value, e.g. max_connections. */
  limit?: number | undefined;
  tab: MetricTab;
  series: Map<number, MetricSeries>;
  range: MetricRange;
}) {
  const primary = series.get(tab.series[0]?.metric ?? 0);
  const value = representativeValue(primary);
  const formatted = primary ? formatMetricValue(value, primary.unit) : "—";
  const trend = formatTrend(primary?.delta);

  return (
    <TabsTrigger presentation="overview-metric" value={tab.key}>
      <span className="font-normal text-(length:--text-caption) text-muted-foreground">
        {tab.label}
      </span>
      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-xl leading-7 font-semibold tracking-tight text-foreground tabular-nums">
          {formatted}
          {limit === undefined ? null : (
            <span className="text-sm font-normal text-muted-foreground">
              {" "}
              / {limit.toLocaleString()}
            </span>
          )}
        </span>
        {trend ? (
          <DeltaChip
            polarity={TAB_POLARITY[tab.key] ?? "neutral"}
            suffix={range.shortLabel}
            trend={trend}
          />
        ) : null}
      </span>
    </TabsTrigger>
  );
}

/**
 * The non-interactive stat tile shown while metrics collection is warming up:
 * same anatomy as TabTrigger (label, latest value) but with a "collecting"
 * status caption instead of a trend, and no chart to switch to.
 */
function CollectingStat({
  tab,
  series,
}: {
  tab: MetricTab;
  series: Map<number, MetricSeries>;
}) {
  const primary = series.get(tab.series[0]?.metric ?? 0);
  const value = representativeValue(primary);
  const formatted = primary ? formatMetricValue(value, primary.unit) : "—";

  return (
    <div className="flex flex-col items-start gap-1 rounded-lg px-3 py-2.5 text-left">
      <span className="text-(length:--text-caption) text-muted-foreground">
        {tab.label}
      </span>
      <span className="text-xl leading-7 font-semibold tracking-tight text-foreground tabular-nums">
        {formatted}
      </span>
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span
          aria-hidden="true"
          className="size-1.5 animate-pulse rounded-full bg-success motion-reduce:animate-none"
        />
        collecting
      </span>
    </div>
  );
}

/**
 * The collecting-state body copy: a concrete "when will it draw" line (derived
 * from the 3-point floor) plus, when known, how long collection has been
 * running. Keeps the promise specific instead of open-ended.
 */
function collectingDescription(coverage: MetricsCoverage): string {
  const remaining = samplesUntilChart(coverage);
  const threshold =
    remaining > 0
      ? `Charts appear after ~${remaining} more ${remaining === 1 ? "sample" : "samples"} — usually within 2–3 minutes.`
      : "Charts appear once a few samples are collected — usually within 2–3 minutes.";

  if (coverage.firstSampleMs === null || coverage.windowEndMs === null) {
    return threshold;
  }

  const elapsedMs = Math.max(0, coverage.windowEndMs - coverage.firstSampleMs);
  return `Collection started ${formatElapsedDuration(elapsedMs)} ago. ${threshold}`;
}

/** Ratios live on a fixed 0-100% axis; the auto domain would tick past 100%. */
const RATIO_Y_DOMAIN: [number, number] = [0, 1];

/**
 * The previous window's series, shifted forward one window so it overlays the
 * current one ("this time last period"). Drawn dashed and translucent in the
 * SAME hue as the live series — identity stays with the metric, and the dash
 * marks it as context, not a measurement (the Axiom/Stripe convention). Null
 * when the previous window has too little data to draw — the overlay is then
 * omitted entirely rather than leaving a phantom legend entry. Only
 * single-series tabs get an overlay: on a two-series tab two identical dashed
 * lines would be unreadable.
 */
function comparisonOverlay(
  primary: MetricTabSeries,
  previousSeries: Map<number, MetricSeries>,
  windowMs: number
): { points: MetricPoint[]; series: ChartSeries } | null {
  const previous = previousSeries.get(primary.metric);
  if (!previous) {
    return null;
  }

  const points = shiftMetricPoints(decodePoints(previous.points), windowMs);
  if (!hasDrawablePoints(points)) {
    return null;
  }

  return {
    points,
    series: {
      color: CHART_COLORS[primary.colorIndex].color,
      dashed: true,
      dotClassName: CHART_COLORS[primary.colorIndex].dotClassName,
      key: `${primary.metric}-previous`,
      label: "previous",
    },
  };
}

/**
 * Empty states that stand in for a chart render flat inside the card, at the
 * chart's own height: a bordered box inside the card read as a second card,
 * and a shorter box made the panel jump between tabs.
 */

function TabChart({
  tab,
  series,
  previousSeries,
  isRefreshing,
  thresholds,
  windowMs,
}: {
  isRefreshing: boolean;
  previousSeries: Map<number, MetricSeries>;
  tab: MetricTab;
  series: Map<number, MetricSeries>;
  thresholds?: ChartThreshold[] | undefined;
  windowMs: number;
}) {
  const present = tab.series
    .map((config) => ({ config, metricSeries: series.get(config.metric) }))
    .filter(
      (
        item
      ): item is {
        config: (typeof tab.series)[number];
        metricSeries: MetricSeries;
      } => item.metricSeries !== undefined
    );

  if (present.length === 0) {
    return (
      <EmptyState
        className="h-64 min-h-0"
        description="These samples require PostgreSQL 16+, or none have been collected yet for this window."
        icon={ChartNoAxesColumn}
        presentation="chart"
        title="No data for this metric"
      />
    );
  }

  const dataSeries = present.map(({ config, metricSeries }) => ({
    key: String(config.metric),
    points: decodePoints(metricSeries.points),
  }));

  // The gate judges the current window alone: a comparison overlay must never
  // resurrect a chart whose own window is still empty.
  const currentRows = mergeSeriesData(dataSeries);
  if (!hasRenderableSpan(currentRows)) {
    return (
      <EmptyState
        className="h-64 min-h-0"
        description="Charts appear once a few samples have been collected for this window."
        icon={ChartNoAxesColumn}
        presentation="chart"
        title="Not enough samples yet"
      />
    );
  }

  const unit = present[0]?.metricSeries.unit ?? MetricUnit.UNSPECIFIED;
  const chartSeries: ChartSeries[] = present.map(({ config }) => ({
    color: CHART_COLORS[config.colorIndex].color,
    dotClassName: CHART_COLORS[config.colorIndex].dotClassName,
    key: String(config.metric),
    label: config.label,
  }));

  // The previous-period overlay is always drawn (no toggle): on single-series
  // tabs it is the chart's built-in "this time last period" context. Two-series
  // tabs skip it — two dashed lines beside two solid ones would be unreadable.
  const primaryConfig = present[0]?.config;
  const isSingleSeries = present.length === 1;
  const overlay =
    isSingleSeries && primaryConfig !== undefined
      ? comparisonOverlay(primaryConfig, previousSeries, windowMs)
      : null;
  if (overlay) {
    chartSeries.push(overlay.series);
    dataSeries.push({ key: overlay.series.key, points: overlay.points });
  }

  // Default gutter axis: the plot reserves space for y-labels so dense series
  // never run underneath them.
  return (
    <div className="h-64 w-full pt-2">
      <MetricChart
        data={overlay ? mergeSeriesData(dataSeries) : currentRows}
        formatDetailedValue={(value) => formatMetricValueDetailed(value, unit)}
        formatValue={(value) => formatMetricValue(value, unit)}
        isRefreshing={isRefreshing}
        series={chartSeries}
        seriesEmphasis={!isSingleSeries}
        thresholds={thresholds}
        {...(unit === MetricUnit.RATIO ? { yDomain: RATIO_Y_DOMAIN } : {})}
        yTickBase={metricTickBase(unit)}
      />
    </div>
  );
}

/**
 * The featured-metrics panel: a range picker over a segmented stat bar of
 * metric tabs (label, big value, period-over-period trend) sitting flush above
 * the selected metric's chart. Reads directly from a QueryMetrics response;
 * metrics absent from the response (e.g. I/O on PostgreSQL < 16) render a
 * graceful empty state. Until any series has enough points to draw, the charts
 * are replaced by one deliberate "collecting metrics" state that keeps the
 * latest values visible.
 */
/**
 * Only draw the max_connections ceiling once the series has climbed within
 * reach of it. Below this fraction the limit is pure headroom: extending the
 * domain to show it would flatten the data into a line at the bottom, and an
 * unextended domain would never include it anyway.
 */
/**
 * max_connections as a soft max: the axis always reaches the limit (and grows
 * past it if usage ever does), so the chart answers "how close are we?".
 */
function validConnectionsLimit(
  connectionsLimit: number | undefined
): number | undefined {
  return connectionsLimit !== undefined &&
    Number.isFinite(connectionsLimit) &&
    connectionsLimit > 0
    ? connectionsLimit
    : undefined;
}

function connectionsThresholds(
  connectionsLimit: number | undefined
): ChartThreshold[] | undefined {
  const limit = validConnectionsLimit(connectionsLimit);
  if (limit === undefined) {
    return undefined;
  }
  return [
    {
      extendDomain: true,
      label: `max_connections ${limit.toLocaleString()}`,
      tone: "critical",
      value: limit,
    },
  ];
}

export function InstanceMetricsPanel({
  className,
  connectionsLimit,
  notices,
  response,
  previousResponse,
  isError,
  isPending,
  isRefreshing,
  range,
  onRangeChange,
}: InstanceMetricsPanelProps) {
  if (isPending && !response) {
    return (
      <OverviewCard className={className}>
        <OverviewCardBody>
          <div className="h-96 w-full animate-pulse rounded-lg bg-muted/40 motion-reduce:animate-none" />
        </OverviewCardBody>
      </OverviewCard>
    );
  }

  // Without this branch a failed QueryMetrics would fall through to the
  // "collecting metrics" state and promise data that will never arrive.
  if (isError && !response) {
    return (
      <OverviewCard className={className}>
        <PanelHeader onRangeChange={onRangeChange} range={range} />
        <OverviewCardBody>
          <EmptyState
            className="h-64 min-h-0"
            description="Querylane couldn't load metrics. Refresh to retry."
            icon={ChartNoAxesColumn}
            presentation="chart"
            title="Metrics unavailable"
          />
        </OverviewCardBody>
      </OverviewCard>
    );
  }

  const series = seriesByMetric(response);
  const notice =
    notices && notices.length > 0 ? (
      <OverviewCardBody>
        <p className="text-xs leading-snug text-warning-600 dark:text-warning-400">
          {notices.join(" · ")}
        </p>
      </OverviewCardBody>
    ) : null;
  const coverage = assessMetricsCoverage(response);

  if (coverage.nascent) {
    return (
      <OverviewCard className={className}>
        <PanelHeader onRangeChange={onRangeChange} range={range} />
        {notice}
        <OverviewCardBody className="flex flex-col gap-1">
          <div className="grid w-full grid-cols-2 gap-2 md:grid-cols-4">
            {METRIC_TABS.map((tab) => (
              <CollectingStat key={tab.key} series={series} tab={tab} />
            ))}
          </div>
          <EmptyState
            className="h-64 min-h-0"
            description={collectingDescription(coverage)}
            icon={Activity}
            presentation="chart"
            title="Collecting metrics"
          />
        </OverviewCardBody>
      </OverviewCard>
    );
  }

  const previousSeries = seriesByMetric(previousResponse);
  const thresholds = connectionsThresholds(connectionsLimit);

  const anyComparison = METRIC_TABS.some((tab) => {
    const metric = tab.series[0]?.metric;
    return (
      metric !== undefined && formatTrend(series.get(metric)?.delta) !== null
    );
  });
  return (
    <OverviewCard className={className}>
      <PanelHeader
        note={anyComparison ? undefined : noComparisonCaption(range)}
        onRangeChange={onRangeChange}
        range={range}
      />
      {notice}
      <OverviewCardBody>
        <Tabs defaultValue={METRIC_TABS[0]?.key}>
          <TabsList
            className="grid h-auto w-full grid-cols-2 group-data-horizontal/tabs:h-auto md:grid-cols-4"
            presentation="overview"
          >
            {METRIC_TABS.map((tab) => (
              <TabTrigger
                key={tab.key}
                limit={
                  tab.key === "connections"
                    ? validConnectionsLimit(connectionsLimit)
                    : undefined
                }
                range={range}
                series={series}
                tab={tab}
              />
            ))}
          </TabsList>
          {METRIC_TABS.map((tab) => (
            <TabsContent key={tab.key} presentation="overview" value={tab.key}>
              <TabChart
                isRefreshing={isRefreshing}
                previousSeries={previousSeries}
                series={series}
                tab={tab}
                thresholds={tab.key === "connections" ? thresholds : undefined}
                windowMs={metricRangeWindowMs(range)}
              />
            </TabsContent>
          ))}
        </Tabs>
      </OverviewCardBody>
    </OverviewCard>
  );
}
