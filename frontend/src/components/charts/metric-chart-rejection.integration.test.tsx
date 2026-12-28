import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MetricChart, MetricSparkline } from "./metric-chart";

rs.mock("@/components/charts/metric-time-chart", () => {
  throw new Error("Module initialization failed");
});
rs.mock("@/components/charts/sparkline-chart", () => {
  throw new Error("Module initialization failed");
});

afterEach(() => {
  cleanup();
  rs.unstubAllGlobals();
});

test("rejected chart imports stay local with a Reload page action and no cached-import retry", async () => {
  const reports: unknown[] = [];
  rs.stubGlobal("reportError", (error: unknown) => {
    reports.push(error);
  });
  const user = userEvent.setup();
  const onCaughtError = rs.fn();
  const reloadPage = rs.fn();
  const view = render(
    <>
      <p>Instance controls</p>
      <MetricChart
        data={[]}
        formatValue={String}
        reloadPage={reloadPage}
        series={[]}
      />
      <MetricSparkline color="currentColor" data={[]} seriesKey="read" />
    </>,
    { onCaughtError }
  );
  const failure = await screen.findByRole("alert");
  expect(failure.textContent).toContain("Reload the page");
  expect(screen.getByText("Instance controls")).toBeTruthy();
  expect(
    await screen.findByRole("img", { name: "Metric trend unavailable" })
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Retry chart" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Reload page" }));
  expect(reloadPage).toHaveBeenCalledTimes(1);
  const initialCaughtCount = onCaughtError.mock.calls.length;

  // Prop and time-window changes after a permanently rejected lazy import must
  // stay stably in the reload-only state without re-throwing.
  view.rerender(
    <>
      <MetricChart
        data={[{ read: 10, time: 1000 }]}
        domain={[1000, 2000]}
        formatValue={String}
        reloadPage={reloadPage}
        series={[
          {
            color: "currentColor",
            dotClassName: "bg-chart-1",
            key: "read",
            label: "Read",
          },
        ]}
      />
      <MetricSparkline
        color="currentColor"
        data={[{ read: 10, time: 1000 }]}
        seriesKey="read"
      />
    </>
  );
  const repeatedFailure = await screen.findByRole("alert");
  expect(repeatedFailure.textContent).toContain("Reload the page");
  expect(screen.queryByRole("button", { name: "Retry chart" })).toBeNull();
  expect(screen.getByRole("button", { name: "Reload page" })).toBeTruthy();
  expect(
    screen.getByRole("img", { name: "Metric trend unavailable" })
  ).toBeTruthy();
  expect(onCaughtError).toHaveBeenCalledTimes(initialCaughtCount);
  expect(reports).toEqual([
    new Error("Module initialization failed"),
    new Error("Module initialization failed"),
  ]);
});
