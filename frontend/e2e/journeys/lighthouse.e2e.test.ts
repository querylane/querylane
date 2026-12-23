import type { Locator } from "playwright/test";
import lighthouse from "../../lighthouse.config.cjs";
import { LIGHTHOUSE_MOCK_RESPONSES } from "../../quality/performance/lighthouse/responses";
import { expect, test } from "./browser.test-utils";
import { mockRpc } from "./rpc-network.test-utils";

const isRpc = (method: string): method is `${string}/${string}` =>
  method.includes("/");

const ORDERS_HEADING_RE = /public\.orders/u;
const FILTER_BUTTON_NAME = /^Filter(?: \d+)?$/u;

test("data explorer: Lighthouse route covers manual accessibility contracts", {
  tag: ["@feat:data-explorer", "@a11y"],
}, async ({ checkAccessibility, page }) => {
  const [lighthouseUrl] = lighthouse.ci.collect.url;

  if (lighthouseUrl === undefined || lighthouseUrl.length === 0) {
    throw new Error("Missing Lighthouse target");
  }

  const { pathname, search } = new URL(lighthouseUrl);

  await Promise.all(
    Object.entries(LIGHTHOUSE_MOCK_RESPONSES).map(async ([method, body]) => {
      if (!isRpc(method)) {
        throw new Error(`Expected an RPC service and method: ${method}`);
      }

      await mockRpc(page, method, body);
    })
  );

  await page.goto(`${pathname}${search}`);

  await expect(
    page.getByRole("heading", { name: ORDERS_HEADING_RE })
  ).toBeVisible();

  await expect(
    page.getByText("ada@example.com", { exact: true })
  ).toBeVisible();

  await checkAccessibility();

  await expect(page.getByRole("main")).toBeVisible();

  const objects = page.getByRole("complementary", { name: "Database objects" });
  const dataTab = page.getByRole("tab", { name: "Data", exact: true });

  await expect(objects).toBeVisible();

  await expect(page.getByRole("tablist").first()).toBeVisible();

  await expect(dataTab).toHaveAttribute("aria-selected", "true");

  const refreshRowsButton = page.getByRole("button", { name: "Refresh rows" });

  await expect(refreshRowsButton).toBeVisible();

  await refreshRowsButton.focus();

  await expect(refreshRowsButton).toBeFocused();

  const filterInput = objects.getByPlaceholder("Filter…");

  await expect(filterInput).toBeVisible();

  await filterInput.focus();

  await expect(filterInput).toBeFocused();

  const tabTo = async (target: Locator) => {
    await page.keyboard.press("Tab");

    await expect(target).toBeFocused();
  };

  await tabTo(objects.getByRole("button", { name: "public", exact: true }));

  await tabTo(objects.getByRole("button", { name: "Tables", exact: true }));

  await tabTo(objects.getByRole("button", { name: "orders" }));

  await tabTo(objects.getByRole("button", { name: "billing", exact: true }));

  await tabTo(
    page.getByRole("button", { name: "Instance: Production Postgres" })
  );

  await tabTo(page.getByRole("button", { name: "Database: appdb" }));

  await tabTo(page.getByRole("link", { name: "Querylane on GitHub" }));

  await tabTo(page.getByRole("button", { name: "Switch to dark mode" }));

  await tabTo(dataTab);

  await tabTo(page.getByRole("tabpanel", { name: "Data", exact: true }));

  await tabTo(page.getByRole("button", { name: FILTER_BUTTON_NAME }));
});
