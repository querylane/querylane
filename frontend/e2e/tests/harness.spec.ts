import { e2eEnv } from "../env";
import config from "../playwright.config";
import { expect, test } from "./base";

test("harness: preserve failure signals, traces and reduced motion", async ({
  page,
}) => {
  const retries = Array.isArray(config.retries)
    ? config.retries.map(({ condition, count }) => ({
        assertion: condition?.test(
          "Error: expect(locator).toBeVisible() failed"
        ),
        count,
        workerExit: condition?.test(
          "Error: worker process exited unexpectedly (code=1, signal=null)"
        ),
      }))
    : config.retries;
  expect(retries).toEqual(
    e2eEnv.CI ? [{ assertion: false, count: 1, workerExit: true }] : 0
  );
  expect(config.retryStrategy).toBe("deferred");
  expect(config.failOnFlakyTests).toBe(e2eEnv.CI);
  expect(config.use?.trace).toEqual({
    mode: "retain-on-failure",
    snapshots: { aria: true, dom: true, screen: true },
  });
  expect(config.use?.reducedMotion).toBe("reduce");
  expect(
    await page.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches
    )
  ).toBe(true);
});
