import { Activity, ChartNoAxesColumn, Clock } from "lucide-react";
import type { ChartThreshold } from "@/components/charts/chart-context";
import { ChartRangePicker } from "@/components/charts/chart-range-picker";
import { DeltaChip } from "@/components/console-pages/layout/metric-display";
import {
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
} from "@/components/console-pages/layout/overview-kit";
import type { DeltaPolarity } from "@/components/console-pages/layout/overview-kit-classes";
import { EmptyState } from "@/components/section-feedback/empty-state";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/querylane/layout/tabs";
import type { MetricsCoverage } from "@/lib/metrics/coverage";
import {
  assessMetricsCoverage,
  samplesUntilChart,
} from "@/lib/metrics/coverage";
import { formatElapsedDuration, formatMetricValue } from "@/lib/metrics/format";
import type { MetricRange } from "@/lib/metrics/ranges";
import {
  METRIC_RANGES,
  metricRangeWindowMs,
  noComparisonCaption,
} from "@/lib/metrics/ranges";
import { seriesByMetric } from "@/lib/metrics/series";
import type { MetricTab } from "@/lib/metrics/tabs";
import { METRIC_TABS } from "@/lib/metrics/tabs";
import { formatTrend, representativeValue } from "@/lib/metrics/trend";
import type {
  MetricSeries,
  QueryMetricsResponse,
} from "@/protogen/querylane/console/v1alpha1/metrics_pb";
import { TabChart } from "./metric-tab-chart";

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

const RangeControl = ({
  onRangeChange,
  range,
}: {
  onRangeChange: (rangeHours: number) => void;
  range: MetricRange;
}) => (
  <span className="flex items-center gap-1.5 text-muted-foreground">
    <Clock aria-hidden="true" className="size-3.5" />
    <ChartRangePicker
      onRangeChange={onRangeChange}
      options={METRIC_RANGES}
      range={range}
    />
  </span>
);

const PanelHeader = ({
  note,
  range,
  onRangeChange,
}: {
  note?: string | undefined;
  range: MetricRange;
  onRangeChange: (rangeHours: number) => void;
}) => (
  <OverviewCardHeader
    action={<RangeControl onRangeChange={onRangeChange} range={range} />}
    icon={Activity}
    meta={note}
    title="Metrics"
  />
);

const TAB_POLARITY: Record<string, DeltaPolarity> = {
  "cache-hit": "higher-is-better",
};

const TabTrigger = ({
  limit,
  tab,
  series,
  range,
}: {
  limit?: number | undefined;
  tab: MetricTab;
  series: Map<number, MetricSeries>;
  range: MetricRange;
}) => {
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
};

const CollectingStat = ({
  tab,
  series,
}: {
  tab: MetricTab;
  series: Map<number, MetricSeries>;
}) => {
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
};

const collectingDescription = (coverage: MetricsCoverage) => {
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
};

const validConnectionsLimit = (connectionsLimit: number | undefined) =>
  connectionsLimit !== undefined &&
  Number.isFinite(connectionsLimit) &&
  connectionsLimit > 0
    ? connectionsLimit
    : undefined;

const connectionsThresholds = (connectionsLimit: number | undefined) => {
  const limit = validConnectionsLimit(connectionsLimit);

  return limit === undefined
    ? undefined
    : ([
        {
          extendDomain: true,
          label: `max_connections ${limit.toLocaleString()}`,
          tone: "critical",
          value: limit,
        },
      ] satisfies ChartThreshold[]);
};

const InstanceMetricsPanel = ({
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
}: InstanceMetricsPanelProps) => {
  const series = seriesByMetric(response);

  const notice =
    notices && notices.length > 0 ? (
      <OverviewCardBody>
        <p className="text-xs leading-snug text-warning-600 dark:text-warning-400">
          {notices.join(" · ")}
        </p>
      </OverviewCardBody>
    ) : null;

  const previousSeries = seriesByMetric(previousResponse);

  const tabThresholds = new Map<string, ChartThreshold[] | undefined>([
    ["connections", connectionsThresholds(connectionsLimit)],
  ]);

  if (isPending && !response) {
    return (
      <OverviewCard className={className}>
        <OverviewCardBody>
          <div className="h-96 w-full animate-pulse rounded-lg bg-muted/40 motion-reduce:animate-none" />
        </OverviewCardBody>
      </OverviewCard>
    );
  }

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
                thresholds={tabThresholds.get(tab.key)}
                windowMs={metricRangeWindowMs(range)}
              />
            </TabsContent>
          ))}
        </Tabs>
      </OverviewCardBody>
    </OverviewCard>
  );
};

export { InstanceMetricsPanel };
