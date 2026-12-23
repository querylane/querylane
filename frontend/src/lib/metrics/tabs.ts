import { MetricId } from "@/protogen/querylane/console/v1alpha1/metrics_pb";

type ChartColorIndex = 1 | 2 | 3 | 4 | 5;

/** A chart tab: one or more series rendered together on a shared axis. */
export interface MetricTab {
  /** Stable key for the tab trigger. */
  key: string;
  label: string;
  /** Series drawn in this tab, in draw order. */
  series: MetricTabSeries[];
}

export interface MetricTabSeries {
  /** Which `--chart-N` token drives the stroke/fill (1-based). */
  colorIndex: ChartColorIndex;
  /** Legend label; omitted for single-series tabs. */
  label: string;
  metric: MetricId;
}

/**
 * Chart colors keyed by `--chart-N` index: `color` is the SVG mark value,
 * `dotClassName` a Tailwind background utility for legend/tooltip dots. The
 * class strings are literals so Tailwind's static extraction keeps them.
 */
export const CHART_COLORS: Record<
  ChartColorIndex,
  { color: string; dotClassName: string }
> = {
  1: { color: "var(--color-chart-1)", dotClassName: "bg-chart-1" },
  2: { color: "var(--color-chart-2)", dotClassName: "bg-chart-2" },
  3: { color: "var(--color-chart-3)", dotClassName: "bg-chart-3" },
  4: { color: "var(--color-chart-4)", dotClassName: "bg-chart-4" },
  5: { color: "var(--color-chart-5)", dotClassName: "bg-chart-5" },
};

/** The metrics featured on the instance overview, and their tab grouping. */
export const METRIC_TABS: MetricTab[] = [
  {
    key: "transactions",
    label: "Transactions",
    series: [
      { colorIndex: 1, label: "tps", metric: MetricId.TRANSACTIONS_PER_SECOND },
    ],
  },
  {
    key: "connections",
    label: "Connections",
    series: [
      {
        colorIndex: 2,
        label: "connections",
        metric: MetricId.CONNECTIONS_TOTAL,
      },
    ],
  },
  {
    key: "cache-hit",
    label: "Cache hit",
    series: [
      { colorIndex: 3, label: "hit ratio", metric: MetricId.CACHE_HIT_RATIO },
    ],
  },
  {
    key: "io",
    label: "Disk I/O",
    series: [
      {
        colorIndex: 4,
        label: "read",
        metric: MetricId.IO_READ_BYTES_PER_SECOND,
      },
      {
        colorIndex: 5,
        label: "write",
        metric: MetricId.IO_WRITE_BYTES_PER_SECOND,
      },
    ],
  },
];

/**
 * Every metric id queried for the overview page: the tab series plus storage,
 * which has no tab but feeds the header stat tile's sparkline.
 */
export const OVERVIEW_METRIC_IDS: MetricId[] = [
  ...METRIC_TABS.flatMap((tab) => tab.series.map((series) => series.metric)),
  MetricId.STORAGE_TOTAL_BYTES,
];
