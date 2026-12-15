import type {
  ChartRow,
  ChartSeries,
  ChartThreshold,
} from "@/components/charts/chart-context";
import type { ChartTickBase } from "@/lib/chart/scale";
import { niceAxisTicks } from "@/lib/chart/scale";

const Y_DOMAIN_SEGMENTS = 4;

const rowMax = (row: ChartRow, series: ChartSeries[], stacked: boolean) => {
  let max = 0;
  let stackSum = 0;

  for (const item of series) {
    const value = row[item.key];

    if (typeof value !== "number" || !Number.isFinite(value)) {
      continue;
    }

    if (stacked && !(item.dashed === true)) {
      stackSum += value;
    } else {
      max = Math.max(max, value);
    }
  }

  return Math.max(max, stackSum);
};

const yAxisMax = ({
  data,
  series,
  stacked,
  thresholds,
}: {
  data: ChartRow[];
  series: ChartSeries[];
  stacked: boolean;
  thresholds: ChartThreshold[] | undefined;
}) => {
  let max = 0;

  for (const row of data) {
    max = Math.max(max, rowMax(row, series, stacked));
  }

  const domainThresholds = thresholds ?? [];

  for (const threshold of domainThresholds) {
    if (threshold.extendDomain === true) {
      max = Math.max(max, threshold.value);
    }
  }

  return max;
};

const evenTicks = ([min, max]: [number, number]) => {
  const step = (max - min) / Y_DOMAIN_SEGMENTS;

  return Array.from(
    { length: Y_DOMAIN_SEGMENTS + 1 },
    (_, index) => min + index * step
  );
};

export const resolveValueAxis = ({
  data,
  drawMode,
  series,
  thresholds,
  yDomain,
  yTickBase,
}: {
  data: ChartRow[];
  drawMode: "area" | "line" | "stacked";
  series: ChartSeries[];
  thresholds: ChartThreshold[] | undefined;
  yDomain: [number, number] | undefined;
  yTickBase: ChartTickBase;
}) => {
  if (yDomain) {
    return { domain: yDomain, ticks: evenTicks(yDomain) } satisfies {
      domain: [number, number];
      ticks: number[];
    };
  }

  const ticks = niceAxisTicks(
    yAxisMax({ data, series, stacked: drawMode === "stacked", thresholds }),
    yTickBase
  ) ?? [0, 1];

  return { domain: [0, ticks.at(-1) ?? 1], ticks } satisfies {
    domain: [number, number];
    ticks: number[];
  };
};
