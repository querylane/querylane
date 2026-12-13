import {
  dataViewerGrants,
  demoGrants,
  instanceViewerGrants,
  serveRestrictedConsole,
} from "../fixtures/permissions.fixture";
import {
  ACTIVITY_URL,
  DATABASE_URL,
  INSTANCE_URL,
  mockConsoleResources,
} from "../visual/console/console-resource.fixture";
import { expect, test } from "./browser.test-utils";
import {
  mockRpc,
  mockRpcResponse,
  mockRpcStream,
} from "./rpc-network.test-utils";

const SEARCH_DEBOUNCE_WINDOW_MS = 250;
const ANNOUNCEMENT_WINDOW_MS = 650;

const privatePaletteRpcs = [
  "SchemaService/ListSchemas",
  "TableService/ListTables",
  "ViewService/ListViews",
  "RoleService/ListRoles",
] as const;

test("demo visitors see application counts while individual sessions stay private", async ({
  page,
}) => {
  const activity = {
    activeConnections: 7,
    totalConnections: 7,
    maxConnections: 100,
    byApplication: [
      {
        applicationName: "api-gateway",
        activeConnections: 7,
        totalConnections: 7,
      },
    ],
  };

  await mockConsoleResources(page, { activity });

  await mockRpc(page, "InstanceService/CheckInstanceHealth", {
    health: { connectionActivity: activity },
  });

  await serveRestrictedConsole(page, demoGrants, { publicDemo: true });

  await page.goto(INSTANCE_URL);

  const row = page.getByRole("row").filter({ hasText: "api-gateway" });

  await expect(row.getByRole("cell", { name: "7", exact: true })).toHaveCount(
    2
  );

  await page.goto(ACTIVITY_URL);

  await expect(
    page.getByText(
      "Viewing individual sessions is disabled on this public demo."
    )
  ).toBeVisible();
});

test("the connections ledger explains when there are no client connections", async ({
  page,
}) => {
  await mockConsoleResources(page);

  await mockRpc(page, "InstanceService/CheckInstanceHealth", {
    health: { connectionActivity: { maxConnections: 50 } },
  });

  await page.goto(INSTANCE_URL);

  await expect(
    page.getByRole("cell", { name: "No client connections right now." })
  ).toBeVisible();
});

test("a viewer cannot open the SQL workbench through a deep link", async ({
  page,
}) => {
  await mockConsoleResources(page);

  await serveRestrictedConsole(page, dataViewerGrants);

  await page.goto(`${DATABASE_URL}/workbench`);

  await expect(
    page.getByText("Running SQL isn't included in your access.")
  ).toBeVisible();

  await expect(
    page.getByRole("button", { name: "Open example query" })
  ).toHaveCount(0);
});

test("the command palette announces allowed matches without requesting restricted data", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-06-15T12:00:00Z") });

  await mockConsoleResources(page);

  await serveRestrictedConsole(page, instanceViewerGrants);

  await Promise.all(
    privatePaletteRpcs.map((method) =>
      mockRpcResponse(page, method, () => {
        throw new Error(`Restricted palette must not request ${method}`);
      })
    )
  );

  await page.goto(DATABASE_URL);

  await expect(
    page.getByText("The database overview isn't included in your access.")
  ).toBeVisible();

  await expect(page.getByLabel("Database: customer_events")).toBeVisible();

  await page.getByRole("button", { name: "Search or jump to" }).click();

  const dialog = page.getByRole("dialog", { name: "Search or jump to" });

  await expect(
    dialog.getByText("Instance overview", { exact: true })
  ).toBeVisible();

  await expect(dialog.getByText("SQL workbench", { exact: true })).toHaveCount(
    0
  );

  await expect(dialog.getByText("Data Explorer", { exact: true })).toHaveCount(
    0
  );

  await expect(dialog.getByText("Roles", { exact: true })).toHaveCount(0);

  await page.clock.pauseAt(new Date("2026-06-15T12:01:00Z"));

  const search = dialog.getByRole("combobox", {
    name: "Search tables, screens, roles, or saved queries",
  });

  const announcements = page.getByRole("status");

  await search.fill("Instance overview");

  await page.clock.runFor(ANNOUNCEMENT_WINDOW_MS);

  await expect(announcements.filter({ hasText: "1 result" })).toHaveText(
    "1 result"
  );

  await search.fill("shipments");

  await page.clock.runFor(SEARCH_DEBOUNCE_WINDOW_MS);

  await expect(
    dialog.getByText("No matches: try a table or role name")
  ).toBeVisible();

  await search.press("Escape");

  await page.clock.runFor(ANNOUNCEMENT_WINDOW_MS);

  await expect(dialog).toBeHidden();

  await expect(announcements.filter({ hasText: "No results" })).toHaveCount(0);
});

test("example queries open in a new tab without running", async ({ page }) => {
  await mockConsoleResources(page);

  await mockRpc(page, "SQLService/ValidateQuery", {});

  await mockRpcStream(page, "SQLService/ExecuteQuery", {
    respond: () => {
      throw new Error("Opening an example must not execute the query");
    },
  });

  await page.goto(`${DATABASE_URL}/workbench`);

  await page.getByRole("button", { name: "Open example query" }).click();

  await page.getByRole("menuitem", { name: "Running sales total" }).click();

  const tabs = page.getByRole("tablist", { name: "Query tabs" });

  await expect(tabs.getByRole("tab", { name: "Query 1" })).toBeVisible();

  await expect(
    tabs.getByRole("tab", { name: "Query 2", selected: true })
  ).toBeVisible();

  await expect(
    page.getByRole("textbox", { name: "SQL editor, Query 2" })
  ).toContainText("running_total");

  await expect(page.getByText("No results yet", { exact: true })).toBeVisible();
});
