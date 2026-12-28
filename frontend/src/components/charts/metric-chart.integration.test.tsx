import { create } from "@bufbuild/protobuf";
import { afterEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { use } from "react";
import type { ChartRow, ChartSeries } from "@/components/charts/chart-context";
import { InstanceMetricsPanel } from "@/components/console-pages/instance-metrics-panel";
import { Input } from "@/components/ui/input";
import { metricRangeByHours } from "@/lib/metrics";
import { createReactRootErrorHandlers } from "@/lib/react-root-errors";
import {
  MetricId,
  MetricKind,
  MetricUnit,
  QueryMetricsResponseSchema,
} from "@/protogen/querylane/console/v1alpha1/metrics_pb";
import { MetricChart, MetricSparkline } from "./metric-chart";

const boundary = rs.hoisted(() => ({
  failChartWhen: null as
    | ((props: { data: ChartRow[]; series: ChartSeries[] }) => Error | null)
    | null,
  mode: "healthy" as "chunk-error" | "failed" | "healthy" | "loading",
  onRender: rs.fn(),
  pending: Promise.withResolvers<void>(),
}));

// The optional runtime is the external boundary; the lazy wrapper stays real.
function RuntimeChart(props: { data: ChartRow[]; series: ChartSeries[] }) {
  boundary.onRender();
  if (boundary.mode === "loading") {
    use(boundary.pending.promise);
  }
  const conditionalFailure = boundary.failChartWhen?.(props) ?? null;
  if (conditionalFailure !== null) {
    throw conditionalFailure;
  }
  if (boundary.mode === "chunk-error") {
    throw new Error("Loading chunk metric-time-chart failed.");
  }
  if (boundary.mode === "failed") {
    throw new Error("Chart render failed");
  }
  return (
    <p data-testid="healthy-metric-plot">
      Healthy metric plot ({props.data.length})
    </p>
  );
}
function RuntimeTrend(props: { data: ChartRow[]; seriesKey: string }) {
  if (boundary.mode === "failed") {
    throw new Error("Trend render failed");
  }
  return (
    <p data-testid="healthy-trend">
      Healthy trend ({props.seriesKey}:{props.data.length})
    </p>
  );
}
rs.mock("@/components/charts/metric-time-chart", () => ({
  MetricTimeChart: RuntimeChart,
}));
rs.mock("@/components/charts/sparkline-chart", () => ({
  SparklineChart: RuntimeTrend,
}));

function collectChartReports() {
  const reports: unknown[] = [];
  rs.stubGlobal("reportError", (error: unknown) => {
    reports.push(error);
  });
  return reports;
}

afterEach(() => {
  cleanup();
  rs.unstubAllGlobals();
  sessionStorage.clear();
  boundary.onRender.mockClear();
  boundary.failChartWhen = null;
  boundary.mode = "healthy";
});

const series: ChartSeries[] = [
  {
    key: "read",
    label: "Read",
    color: "currentColor",
    dotClassName: "bg-chart-1",
  },
  {
    key: "write",
    label: "Write",
    color: "currentColor",
    dotClassName: "bg-chart-2",
  },
];

const EMPTY_ROWS: ChartRow[] = [];
const CONNECTIONS_TAB_PATTERN = /Connections/u;
const DISK_IO_TAB_PATTERN = /Disk I\/O/u;

function Panel({
  data = EMPTY_ROWS,
  domain,
  isRefreshing = false,
  reloadPage,
}: {
  data?: ChartRow[];
  domain?: [number, number] | undefined;
  isRefreshing?: boolean;
  reloadPage?: (() => void) | undefined;
}) {
  return (
    <>
      <Input aria-label="Range" defaultValue="24 hours" />
      <MetricChart
        data={data.map((row) => ({ ...row }))}
        domain={domain}
        formatValue={(value) => `${value} req/s`}
        isRefreshing={isRefreshing}
        reloadPage={reloadPage}
        series={series.map((item) => ({ ...item }))}
      />
    </>
  );
}

test("loading reserves a contextual non-focusable plot and legend, then settles", async () => {
  boundary.pending = Promise.withResolvers<void>();
  boundary.mode = "loading";
  render(<Panel />);
  const pending = await screen.findByRole("status", {
    name: "Loading metric chart",
  });
  expect(pending.textContent).toContain("Read");
  expect(pending.textContent).toContain("Write");
  expect(pending.querySelector("button, input, [tabindex]")).toBeNull();
  act(() => {
    // Retry the same use() with its fulfilled promise, like a real resource.
    boundary.pending.resolve();
  });
  expect(await screen.findByTestId("healthy-metric-plot")).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();
});

test("a render failure stays local; controls keep state and explicit retry recovers", async () => {
  const reports = collectChartReports();
  const user = userEvent.setup();
  boundary.mode = "failed";
  render(<Panel />, { onCaughtError: rs.fn() });
  const failure = await screen.findByRole("alert");
  expect(failure.textContent).toContain("Chart unavailable");
  const retry = screen.getByRole("button", { name: "Retry chart" });
  expect(retry.getAttribute("type")).toBe("button");
  const range = screen.getByRole("textbox", { name: "Range" });
  await user.clear(range);
  await user.type(range, "1 hour");
  boundary.mode = "healthy";
  await user.click(retry);
  expect(await screen.findByTestId("healthy-metric-plot")).toBeTruthy();
  expect(screen.getByDisplayValue("1 hour")).toBe(range);
  expect(reports).toEqual([new Error("Chart render failed")]);
});

test("a failed chart ignores unrelated rerenders and resets automatically when data or domain changes", async () => {
  const reports = collectChartReports();
  const initialData: ChartRow[] = [
    { read: 10, time: 1000, write: 4 },
    { read: 14, time: 2000, write: 6 },
  ];
  const nextRangeData: ChartRow[] = [
    { read: 5, time: 3000, write: 2 },
    { read: 7, time: 4000, write: 3 },
  ];
  boundary.mode = "failed";
  const onCaughtError = rs.fn();
  const view = render(<Panel data={initialData} domain={[1000, 2000]} />, {
    onCaughtError,
  });
  await screen.findByRole("alert");
  const rendersAfterFailure = boundary.onRender.mock.calls.length;

  // Fresh array/callback references and isRefreshing toggle must not thrash the boundary.
  view.rerender(
    <Panel data={initialData} domain={[1000, 2000]} isRefreshing={true} />
  );
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(boundary.onRender).toHaveBeenCalledTimes(rendersAfterFailure);

  // Switching data/time window resets the boundary automatically without clicking retry.
  boundary.mode = "healthy";
  view.rerender(
    <Panel data={nextRangeData} domain={[3000, 4000]} isRefreshing={false} />
  );
  expect(await screen.findByTestId("healthy-metric-plot")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(reports).toEqual([new Error("Chart render failed")]);
});

test("a failed chart resets when only the domain changes while rows stay identical", async () => {
  const reports = collectChartReports();
  const constantRows: ChartRow[] = [
    { read: 10, time: 1000, write: 4 },
    { read: 14, time: 2000, write: 6 },
  ];
  boundary.mode = "failed";
  const view = render(<Panel data={constantRows} domain={[1000, 2000]} />, {
    onCaughtError: rs.fn(),
  });
  await screen.findByRole("alert");

  boundary.mode = "healthy";
  view.rerender(<Panel data={constantRows} domain={[1500, 2500]} />);
  expect(await screen.findByTestId("healthy-metric-plot")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(reports).toEqual([new Error("Chart render failed")]);
});

test("frozen errors and null-prototype throws stay contained inside the chart boundary without duplicate reports", async () => {
  const originalReportError = globalThis.reportError;
  const reportErrorSpy = rs.fn();
  globalThis.reportError = reportErrorSpy;
  const { onCaughtError } = createReactRootErrorHandlers();
  try {
    const frozenError = Object.freeze(new Error("Frozen chart crash"));
    boundary.failChartWhen = () => frozenError;
    const frozenView = render(<Panel />, { onCaughtError });
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Range" })).toBeTruthy();
    await waitFor(() => {
      expect(reportErrorSpy).toHaveBeenCalledTimes(1);
    });
    expect(reportErrorSpy).toHaveBeenCalledWith(frozenError);
    frozenView.unmount();

    reportErrorSpy.mockClear();
    const nullProto = new Error("Null prototype throw");
    Object.setPrototypeOf(nullProto, null);
    boundary.failChartWhen = () => nullProto;
    render(<Panel />, { onCaughtError });
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Range" })).toBeTruthy();
    await waitFor(() => {
      expect(reportErrorSpy).toHaveBeenCalledTimes(1);
    });
  } finally {
    globalThis.reportError = originalReportError;
  }
});

test("a chunk load error triggers one-shot reload recovery and offers a Reload page button without fake retry", async () => {
  const reports = collectChartReports();
  const user = userEvent.setup();
  const reloadPage = rs.fn();
  boundary.mode = "chunk-error";
  const firstView = render(<Panel reloadPage={reloadPage} />, {
    onCaughtError: rs.fn(),
  });
  const firstFailure = await screen.findByRole("alert");
  expect(firstFailure.textContent).toContain("Reload the page");
  expect(screen.queryByRole("button", { name: "Retry chart" })).toBeNull();
  await waitFor(() => {
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });
  firstView.unmount();

  // Re-mounting the same chunk failure in the same session must not auto-reload again.
  render(<Panel reloadPage={reloadPage} />, { onCaughtError: rs.fn() });
  const secondFailure = await screen.findByRole("alert");
  expect(secondFailure.textContent).toContain("Reload the page");
  expect(screen.queryByRole("button", { name: "Retry chart" })).toBeNull();
  expect(reloadPage).toHaveBeenCalledTimes(1);

  const reloadButton = screen.getByRole("button", { name: "Reload page" });
  expect(reloadButton.getAttribute("type")).toBe("button");
  await user.click(reloadButton);
  expect(reloadPage).toHaveBeenCalledTimes(2);
  expect(reports).toEqual([
    new Error("Loading chunk metric-time-chart failed."),
    new Error("Loading chunk metric-time-chart failed."),
  ]);
});

test("a failed sparkline has a concise accessible placeholder and resets when new data arrives", async () => {
  const reports = collectChartReports();
  boundary.mode = "failed";
  const view = render(
    <MetricSparkline
      color="currentColor"
      data={[{ read: 1, time: 1000 }]}
      seriesKey="read"
    />,
    { onCaughtError: rs.fn() }
  );
  expect(
    await screen.findByRole("img", { name: "Metric trend unavailable" })
  ).toBeTruthy();
  await waitFor(() => {
    expect(screen.queryByRole("alert")).toBeNull();
  });
  expect(screen.queryByRole("button")).toBeNull();

  boundary.mode = "healthy";
  view.rerender(
    <MetricSparkline
      color="currentColor"
      data={[
        { read: 1, time: 1000 },
        { read: 4, time: 2000 },
      ]}
      seriesKey="read"
    />
  );
  expect(await screen.findByTestId("healthy-trend")).toBeTruthy();
  expect(reports).toEqual([new Error("Trend render failed")]);
});

test("instance metrics panel keeps tabs and range picker usable when one chart fails and recovers on range change", async () => {
  const reports = collectChartReports();
  const user = userEvent.setup();
  const responseForRange = (hours: number, connectionValue: number) =>
    create(QueryMetricsResponseSchema, {
      interval: {
        endTime: { nanos: 0, seconds: BigInt(hours * 3600) },
        startTime: { nanos: 0, seconds: 0n },
      },
      series: [
        {
          delta: { currentValue: connectionValue, previousAvailable: false },
          kind: MetricKind.GAUGE,
          metric: MetricId.CONNECTIONS_TOTAL,
          points: {
            startTime: { nanos: 0, seconds: 0n },
            step: { nanos: 0, seconds: 600n },
            values: [connectionValue, connectionValue, connectionValue],
          },
          unit: MetricUnit.COUNT,
        },
        {
          delta: { currentValue: 120, previousAvailable: false },
          kind: MetricKind.GAUGE,
          metric: MetricId.IO_READ_BYTES_PER_SECOND,
          points: {
            startTime: { nanos: 0, seconds: 0n },
            step: { nanos: 0, seconds: 600n },
            values: [100, 110, 120],
          },
          unit: MetricUnit.BYTES_PER_SECOND,
        },
      ],
    });

  boundary.failChartWhen = ({ data, series: activeSeries }) => {
    const isConnections = activeSeries.some(
      (item) => item.key === String(MetricId.CONNECTIONS_TOTAL)
    );
    const hasBadWindow = data.some(
      (row) => row[String(MetricId.CONNECTIONS_TOTAL)] === 99
    );
    return isConnections && hasBadWindow
      ? new Error("Connections plot failed")
      : null;
  };

  const onRangeChange = rs.fn();
  const view = render(
    <InstanceMetricsPanel
      isError={false}
      isPending={false}
      isRefreshing={false}
      onRangeChange={onRangeChange}
      range={metricRangeByHours(24)}
      response={responseForRange(24, 99)}
    />,
    { onCaughtError: rs.fn() }
  );

  // Connections fails locally while the KPI tab bar and range picker stay usable.
  await user.click(screen.getByRole("tab", { name: CONNECTIONS_TAB_PATTERN }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(reports).toEqual([new Error("Connections plot failed")]);
  reports.length = 0;
  expect(
    screen.getByRole("tab", { name: CONNECTIONS_TAB_PATTERN })
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "1h" })).toBeTruthy();

  // Switching to Disk I/O renders its healthy chart immediately.
  await user.click(screen.getByRole("tab", { name: DISK_IO_TAB_PATTERN }));
  expect(await screen.findByTestId("healthy-metric-plot")).toBeTruthy();

  // Back on Connections (still bad 24h data), click 1h range and supply fresh 1h data.
  await user.click(screen.getByRole("tab", { name: CONNECTIONS_TAB_PATTERN }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "1h" }));
  expect(onRangeChange).toHaveBeenCalledWith(1);

  view.rerender(
    <InstanceMetricsPanel
      isError={false}
      isPending={false}
      isRefreshing={false}
      onRangeChange={onRangeChange}
      range={metricRangeByHours(1)}
      response={responseForRange(1, 14)}
    />
  );
  expect(await screen.findByTestId("healthy-metric-plot")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(reports).toEqual([new Error("Connections plot failed")]);
});
