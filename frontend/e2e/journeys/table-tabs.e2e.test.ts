import type { Page } from "playwright/test";
import { expect, test } from "./browser.test-utils";
import {
  mockExplorerShell,
  mockPaginatedReadRows,
  mockTableCatalog,
} from "./data-explorer.fixture";
import { mockOverviewSupportData } from "./querylane-rpc.fixture";
import { mockRpcResponse, waitForRpc } from "./rpc-network.test-utils";

const ORDERS_URL =
  "/instances/production/databases/appdb/explorer?schema=public&category=tables&name=orders";

const QUICK_RETURN_MS = 100;

test.beforeEach(async ({ page }) => {
  await mockOverviewSupportData(page);

  await mockExplorerShell(page);

  await mockTableCatalog(page);
});

const observePanel = async (page: Page, ...markers: string[]) =>
  await page.evaluateHandle((expected) => {
    const contentVisible = new Set<boolean>();

    const observer = new MutationObserver(() => {
      const panels = document.querySelectorAll(
        '[role="tabpanel"]:not([hidden])'
      );

      const content = panels[0]?.textContent ?? "";

      contentVisible.add(
        panels.length === 1 && expected.some((text) => content.includes(text))
      );
    });

    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();

      return [...contentVisible];
    };
  }, markers);

test("a cold Data link keeps the row visible until Keys is ready", {
  tag: ["@feat:data-explorer", "@flow:navigate"],
}, async ({ page }) => {
  const reads = await mockPaginatedReadRows(page);

  await page.clock.install({ time: new Date("2026-06-15T12:00:00Z") });

  await page.goto(ORDERS_URL);

  await expect(
    page.getByText("ada@example.com", { exact: true })
  ).toBeVisible();

  const keys = page.getByRole("tab", { name: "Keys 3", exact: true });

  await expect(keys).toBeVisible();

  await page.clock.pauseAt(new Date("2026-06-15T12:01:00Z"));

  const continuity = await observePanel(page, "ada@example.com", "orders_pkey");

  await keys.press("Enter");

  await expect(
    page.getByText("orders_email_idx", { exact: true })
  ).toBeVisible();

  expect(await continuity.evaluate((finish) => finish())).toEqual([true]);

  expect(reads).toHaveLength(1);
});

test("switches directly from Constraints to Keys and lets users leave Data while the grid loads", {
  tag: ["@feat:data-explorer", "@flow:navigate"],
}, async ({ page }) => {
  await page.clock.install({ time: new Date("2026-06-15T12:00:00Z") });

  await page.goto(`${ORDERS_URL}&tab=constraints`);

  const keys = page.getByRole("tab", { name: "Keys 3", exact: true });
  const data = page.getByRole("tab", { name: "Data", exact: true });
  const index = page.getByText("orders_email_idx", { exact: true });

  await expect(page.getByText("orders_pkey", { exact: true })).toBeVisible();

  await expect(keys).toBeVisible();

  const continuity = await observePanel(page, "orders_pkey");

  await keys.click();

  await expect(index).toBeVisible();

  expect(await continuity.evaluate((finish) => finish())).toEqual([true]);

  const rows: PromiseWithResolvers<void> = Promise.withResolvers();
  const renderer: PromiseWithResolvers<void> = Promise.withResolvers();

  await mockRpcResponse(page, "TableDataService/ReadRows", async () => {
    await rows.promise;

    return Response.json({ resultSet: { columns: [], rows: [] } });
  });

  await page.route("**/static/js/async/data-grid.*.js", async (route) => {
    await renderer.promise;

    await route.fallback();
  });

  await page.clock.pauseAt(new Date("2026-06-15T12:01:00Z"));

  try {
    await Promise.all([
      waitForRpc(page, "TableDataService/ReadRows"),
      data.click(),
    ]);

    await expect(data).toHaveAttribute("aria-selected", "true");

    await expect(index).toBeVisible();

    const read = page.waitForResponse("**/ReadRows");

    rows.resolve();

    const response = await read;

    await response.finished();

    await page.clock.runFor(QUICK_RETURN_MS);

    await expect(index).toBeVisible();

    await keys.click();
  } finally {
    rows.resolve();

    renderer.resolve();

    await page.clock.resume();
  }

  await expect(page).toHaveURL((url) => url.searchParams.get("tab") === "keys");

  await expect(keys).toHaveAttribute("aria-selected", "true");

  await expect(index).toBeVisible();
});
