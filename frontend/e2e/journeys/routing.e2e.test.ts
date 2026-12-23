import { expect, test } from "./browser.test-utils";
import {
  mockDataExplorerApp,
  mockExplorerShell,
  mockTableCatalog,
} from "./data-explorer.fixture";
import { mockOverviewSupportData } from "./querylane-rpc.fixture";
import { mockRpcWith } from "./rpc-network.test-utils";

const PRODUCTION_INSTANCE_URL_RE = /\/instances\/production\/?$/u;

const APPDB_DATABASE_URL_RE = /\/instances\/production\/databases\/appdb\/?$/u;

const APPDB_EXPLORER_URL_RE =
  /\/instances\/production\/databases\/appdb\/explorer/u;

const CATEGORY_SEARCH_RE = /[?&]category=/u;
const NAME_SEARCH_RE = /[?&]name=/u;

const PUBLIC_ORDERS_HEADING_RE = /public\.orders/u;

test.beforeEach(async ({ page }) => {
  await mockOverviewSupportData(page);
});

test.use({ locateOnlyVisible: true });

test("routing: browser back and forward restore instance database and explorer", {
  tag: ["@feat:routing", "@flow:navigate"],
}, async ({ page }) => {
  await mockDataExplorerApp(page);

  await page.goto("/instances/production");

  expect(
    await page.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches
    )
  ).toBe(true);

  await expect(
    page.getByRole("heading", { name: "Production Postgres" })
  ).toBeVisible();

  await page.goto("/instances/production/databases/appdb");

  await expect(page.getByRole("heading", { name: "appdb" })).toBeVisible();

  await page.goto(
    "/instances/production/databases/appdb/explorer?schema=public&category=tables&name=orders"
  );

  await expect(
    page.getByRole("heading", { name: PUBLIC_ORDERS_HEADING_RE })
  ).toBeVisible();

  await page.goBack();

  await expect(page).toHaveURL(APPDB_DATABASE_URL_RE);

  await expect(page.getByRole("heading", { name: "appdb" })).toBeVisible();

  await page.goBack();

  await expect(page).toHaveURL(PRODUCTION_INSTANCE_URL_RE);

  await expect(
    page.getByRole("heading", { name: "Production Postgres" })
  ).toBeVisible();

  await page.goForward();

  await expect(page).toHaveURL(APPDB_DATABASE_URL_RE);

  await page.goForward();

  await expect(page).toHaveURL(APPDB_EXPLORER_URL_RE);

  await expect(
    page.getByRole("heading", { name: PUBLIC_ORDERS_HEADING_RE })
  ).toBeVisible();
});

test("a navigation chord expires after one second, not at the boundary", {
  tag: ["@feat:routing", "@flow:navigate"],
}, async ({ page }) => {
  const start = Date.parse("2026-06-15T12:00:00Z");

  await page.clock.setFixedTime(start);

  await mockDataExplorerApp(page);

  await page.goto("/instances/production/databases/appdb");

  await expect(page.getByRole("heading", { name: "appdb" })).toBeVisible();

  await page.keyboard.press("g");

  await page.clock.setFixedTime(start + 1001);

  await page.keyboard.press("d");

  await expect(page).toHaveURL(APPDB_DATABASE_URL_RE);

  await page.keyboard.press("g");

  await page.clock.setFixedTime(start + 2001);

  await page.keyboard.press("d");

  await expect(page).toHaveURL(APPDB_EXPLORER_URL_RE);

  await expect(page.getByRole("heading", { name: "public" })).toBeVisible();
});

test("routing: malformed explorer URL params normalize safely", {
  tag: ["@feat:routing", "@flow:error"],
}, async ({ page }) => {
  await mockDataExplorerApp(page);

  await page.goto(
    "/instances/production/databases/appdb/explorer?schema=public&category=wat&name=orders"
  );

  await expect(page.getByRole("heading", { name: "public" })).toBeVisible();

  await expect(page).not.toHaveURL(CATEGORY_SEARCH_RE);

  await expect(page).not.toHaveURL(NAME_SEARCH_RE);
});

test("routing: a view deep link reads metadata and only checks its plan on request", {
  tag: ["@feat:data-explorer", "@flow:navigate"],
}, async ({ page }) => {
  await mockExplorerShell(page);

  await mockTableCatalog(page);

  const plans: Record<string, unknown>[] = [];

  await mockRpcWith(page, "SQLService/ExplainQuery", (request) => {
    plans.push(request);

    return { notices: ["Using the active accounts index"] };
  });

  await page.goto(
    "/instances/production/databases/appdb/explorer?schema=public&category=views&name=active_accounts"
  );

  await expect(
    page.getByRole("heading", { name: "public.active_accounts" })
  ).toBeVisible();

  await expect(
    page.getByText("Customers with an active subscription")
  ).toBeVisible();

  expect(plans).toHaveLength(0);

  await page.getByRole("button", { name: "Check database notices" }).click();

  await expect(page.getByText("Using the active accounts index")).toBeVisible();

  expect(plans).toMatchObject([
    {
      parent: "instances/production/databases/appdb",
      statement: 'SELECT * FROM "public"."active_accounts"',
    },
  ]);
});
