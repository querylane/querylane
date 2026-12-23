import { ChartNoAxesColumn } from "lucide-react";
import type {
  ChartSeries,
  ChartThreshold,
} from "@/components/charts/chart-context";
import { MetricChart } from "@/components/charts/metric-chart";
import { EmptyState } from "@/components/section-feedback/empty-state";
import { hasDrawablePoints, hasRenderableSpan } from "@/lib/metrics/coverage";
import {
  formatMetricValue,
  formatMetricValueDetailed,
  metricTickBase,
} from "@/lib/metrics/format";
import type { MetricPoint } from "@/lib/metrics/series";
import {
  decodePoints,
  mergeSeriesData,
  shiftMetricPoints,
} from "@/lib/metrics/series";
import type { MetricTab, MetricTabSeries } from "@/lib/metrics/tabs";
import { CHART_COLORS } from "@/lib/metrics/tabs";
import type { MetricSeries } from "@/protogen/querylane/console/v1alpha1/metrics_pb";
import { MetricUnit } from "@/protogen/querylane/console/v1alpha1/metrics_pb";

const RATIO_Y_DOMAIN: [number, number] = [0, 1];

const comparisonOverlay = (
  primary: MetricTabSeries,
  previousSeries: Map<number, MetricSeries>,
  windowMs: number
) => {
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
  } satisfies { points: MetricPoint[]; series: ChartSeries } | null;
};

const TabChart = ({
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
}) => {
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

  const formatDetailedValue = (value: number) =>
    formatMetricValueDetailed(value, unit);

  const formatValue = (value: number) => formatMetricValue(value, unit);

  return (
    <div className="h-64 w-full pt-2">
      <MetricChart
        data={overlay ? mergeSeriesData(dataSeries) : currentRows}
        formatDetailedValue={formatDetailedValue}
        formatValue={formatValue}
        isRefreshing={isRefreshing}
        series={chartSeries}
        seriesEmphasis={!isSingleSeries}
        thresholds={thresholds}
        {...(unit === MetricUnit.RATIO ? { yDomain: RATIO_Y_DOMAIN } : {})}
        yTickBase={metricTickBase(unit)}
      />
    </div>
  );
};

export { TabChart };
