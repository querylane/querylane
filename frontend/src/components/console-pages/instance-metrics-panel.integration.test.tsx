import { create } from "@bufbuild/protobuf";
import { afterEach, describe, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ChartRow, ChartSeries } from "@/components/charts/chart-context";
import { InstanceMetricsPanel } from "@/components/console-pages/instance-metrics-panel";
import { DEFAULT_METRIC_RANGE, type MetricRange } from "@/lib/metrics";
import {
  MetricId,
  MetricKind,
  MetricUnit,
  type QueryMetricsResponse,
  QueryMetricsResponseSchema,
} from "@/protogen/querylane/console/v1alpha1/metrics_pb";

rs.mock("@/components/charts/metric-time-chart", () => ({
  MetricTimeChart: MockMetricTimeChart,
}));

const HOUR_SECONDS = 3600;
const DAY_SECONDS = 24 * HOUR_SECONDS;
const DAY_INTERVAL = {
  endTime: { nanos: 0, seconds: BigInt(DAY_SECONDS) },
  startTime: { nanos: 0, seconds: 0n },
};

const CONNECTIONS_TAB_PATTERN = /Connections/u;
const COMPARE_TOGGLE_PATTERN = /compare to previous/iu;

/**
 * Two finite connection samples ending 5 minutes before the window edge — below
 * the three-point floor, so the panel shows the collecting state.
 */
function nascentResponse(): QueryMetricsResponse {
  return create(QueryMetricsResponseSchema, {
    interval: DAY_INTERVAL,
    series: [
      {
        delta: { currentValue: 12, previousAvailable: false },
        kind: MetricKind.GAUGE,
        metric: MetricId.CONNECTIONS_TOTAL,
        points: {
          startTime: {
            nanos: 0,
            seconds: BigInt(DAY_SECONDS - 5 * 60),
          },
          step: { nanos: 0, seconds: 60n },
          values: [11, 12],
        },
        unit: MetricUnit.COUNT,
      },
    ],
  });
}

function hourResponse(
  startSeconds: number,
  values: [number, number, number],
  previousAvailable = false
): QueryMetricsResponse {
  const startTime = { nanos: 0, seconds: BigInt(startSeconds) };
  return create(QueryMetricsResponseSchema, {
    interval: {
      startTime,
      endTime: { nanos: 0, seconds: BigInt(startSeconds + HOUR_SECONDS) },
    },
    series: [
      {
        delta: {
          currentValue: values[2],
          percentChange: 8,
          previousAvailable,
        },
        kind: MetricKind.GAUGE,
        metric: MetricId.CONNECTIONS_TOTAL,
        points: {
          startTime,
          step: { nanos: 0, seconds: 1800n },
          values,
        },
        unit: MetricUnit.COUNT,
      },
    ],
  });
}

function renderPanel(overrides: {
  onRangeChange?: (rangeHours: number) => void;
  previousResponse?: QueryMetricsResponse;
  range?: MetricRange;
  response: QueryMetricsResponse;
}) {
  const onRangeChange = overrides.onRangeChange ?? rs.fn();
  render(
    <InstanceMetricsPanel
      isError={false}
      isPending={false}
      isRefreshing={false}
      onRangeChange={onRangeChange}
      previousResponse={overrides.previousResponse}
      range={overrides.range ?? DEFAULT_METRIC_RANGE}
      response={overrides.response}
    />
  );
  return { onRangeChange };
}

afterEach(() => {
  cleanup();
});

describe("instance metrics panel comparison overlay", () => {
  test("keeps the current samples in time order without a comparison", async () => {
    renderPanel({ response: hourResponse(HOUR_SECONDS, [11, 10, 12]) });
    fireEvent.click(screen.getByRole("tab", { name: CONNECTIONS_TAB_PATTERN }));
    const chart = await screen.findByTestId("metric-time-chart");
    expect(chart.textContent).toBe("11;10;12");
  });

  test("draws the previous-period overlay automatically, with no toggle", async () => {
    renderPanel({
      response: hourResponse(HOUR_SECONDS, [11, 10, 12], true),
      previousResponse: hourResponse(0, [9, 7, 8]),
    });

    // The overlay is always on: there is no switch and no toggle label to hunt
    // for, on any tab.
    fireEvent.click(screen.getByRole("tab", { name: CONNECTIONS_TAB_PATTERN }));
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByText(COMPARE_TOGGLE_PATTERN)).toBeNull();

    // And the old header-level "vs previous" button stays gone.
    expect(screen.queryByRole("button", { name: "vs previous" })).toBeNull();
    const chart = await screen.findByTestId("metric-time-chart");
    expect(chart.textContent).toBe("11,9;10,7;12,8");
  });
});

describe("instance metrics panel nascent coverage", () => {
  test("shows a concrete collecting state below the three-point floor", () => {
    renderPanel({ response: nascentResponse() });

    expect(screen.getByText("Collecting metrics")).toBeTruthy();
    expect(
      screen.getByText(
        "Collection started 5 minutes ago. Charts appear after ~1 more sample — usually within 2–3 minutes."
      )
    ).toBeTruthy();
    // No chart tabs while collecting; stat tiles stay static with live values.
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.getAllByText("collecting")).toHaveLength(4);
  });
});

function MockMetricTimeChart({
  data,
  series,
}: {
  data: ChartRow[];
  series: ChartSeries[];
}) {
  const rows = data.map((row) => series.map(({ key }) => row[key]).join(","));
  return <div data-testid="metric-time-chart">{rows.join(";")}</div>;
}
