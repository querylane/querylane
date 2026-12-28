import { page } from "@rstest/browser";
import { expect, rs, test } from "@rstest/core";
import { screen } from "@testing-library/dom";
import { ScreenshotFrame } from "@/__tests__/browser-test-utils";
import { render } from "@/__tests__/render-ui";
import { Input } from "@/components/ui/input";
import type { ChartRow, ChartSeries } from "./chart-context";
import { MetricChart } from "./metric-chart";

const series: ChartSeries[] = [
  {
    key: "read",
    label: "Read",
    color: "var(--color-chart-1)",
    dotClassName: "bg-chart-1",
  },
  {
    key: "write",
    label: "Write",
    color: "var(--color-chart-2)",
    dotClassName: "bg-chart-2",
  },
  {
    key: "previous",
    label: "Previous",
    color: "var(--color-chart-1)",
    dotClassName: "bg-chart-1",
    dashed: true,
  },
];
const data: ChartRow[] = [
  { time: 1000, read: 12, write: 9, previous: 30 },
  { time: 2000, read: 18, write: 12, previous: 22 },
];
const recoveredRangeData: ChartRow[] = [
  { time: 5000, read: 6, write: 4, previous: 11 },
  { time: 6000, read: 8, write: 5, previous: 10 },
];

test("a runtime render error preserves the chart slot, adjacent plot and editable controls through keyboard retry", async () => {
  const { reportError } = globalThis;
  const reportedError = rs
    .spyOn(globalThis, "reportError")
    .mockImplementation((error: unknown) => {
      if (
        !(
          error instanceof Error &&
          error.message === "Metric formatter unavailable"
        )
      ) {
        reportError(error);
      }
    });
  let failed = true;
  function formatValue(value: number) {
    if (failed) {
      throw new Error("Metric formatter unavailable");
    }
    return String(value);
  }
  try {
    await render(
      <ScreenshotFrame>
        <Input aria-label="Range note" defaultValue="24 hours" />
        <div className="size-72" data-testid="optional-plot">
          <MetricChart
            data={data}
            formatValue={formatValue}
            series={series}
            yAxisMode="inset"
          />
        </div>
        <div className="size-72">
          <MetricChart data={data} formatValue={String} series={series} />
        </div>
      </ScreenshotFrame>,
      { createRootOptions: { onCaughtError: rs.fn() } }
    );
    const failure = page.getByRole("alert");
    await expect.element(failure).toBeVisible();
    expect(reportedError).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Metric formatter unavailable" })
    );
    const slot = screen.getByTestId("optional-plot");
    const before = slot.getBoundingClientRect().height;
    const alertElement = screen.getByRole("alert");
    expect(alertElement.scrollWidth).toBeLessThanOrEqual(
      alertElement.clientWidth
    );
    await expect
      .element(page.getByRole("img", { name: "Metric time series" }))
      .toBeVisible();
    const note = page.getByRole("textbox", { name: "Range note" });
    await note.fill("1 hour");

    const retry = page.getByRole("button", { name: "Retry chart" });
    await expect.element(retry).toHaveAttribute("type", "button");
    await retry.focus();
    await page.keyboard.press("Enter");
    await expect.element(failure).toBeVisible();
    await expect.element(retry).toBeFocused();
    await expect.element(note).toHaveValue("1 hour");

    failed = false;
    await page.keyboard.press("Enter");
    await expect.element(failure).not.toBeVisible();
    await expect.element(note).toHaveValue("1 hour");
    expect(
      screen.getAllByRole("img", { name: "Metric time series" })
    ).toHaveLength(2);
    expect(slot.getBoundingClientRect().height).toBe(before);
  } finally {
    reportedError.mockRestore();
  }
});

test("switching chart data and time range automatically resets a failed panel without layout shift", async () => {
  const { reportError } = globalThis;
  const reportedError = rs
    .spyOn(globalThis, "reportError")
    .mockImplementation((error: unknown) => {
      if (
        !(
          error instanceof Error &&
          error.message === "24h window formatter failed"
        )
      ) {
        reportError(error);
      }
    });
  function formatByRange(value: number) {
    if (value > 15) {
      throw new Error("24h window formatter failed");
    }
    return String(value);
  }
  try {
    const view = await render(
      <ScreenshotFrame>
        <div className="h-64 w-80" data-testid="range-plot">
          <MetricChart
            data={data}
            domain={[1000, 2000]}
            formatValue={formatByRange}
            series={series}
            yAxisMode="inset"
          />
        </div>
      </ScreenshotFrame>,
      { createRootOptions: { onCaughtError: rs.fn() } }
    );
    const failure = page.getByRole("alert");
    await expect.element(failure).toBeVisible();
    const slot = screen.getByTestId("range-plot");
    const heightWhileFailed = slot.getBoundingClientRect().height;

    await view.rerender(
      <ScreenshotFrame>
        <div className="h-64 w-80" data-testid="range-plot">
          <MetricChart
            data={recoveredRangeData}
            domain={[5000, 6000]}
            formatValue={formatByRange}
            series={series}
            yAxisMode="inset"
          />
        </div>
      </ScreenshotFrame>
    );
    await expect.element(failure).not.toBeVisible();
    await expect
      .element(page.getByRole("img", { name: "Metric time series" }))
      .toBeVisible();
    expect(slot.getBoundingClientRect().height).toBe(heightWhileFailed);
  } finally {
    reportedError.mockRestore();
  }
});
