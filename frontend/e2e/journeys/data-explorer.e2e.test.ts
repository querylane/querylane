import type { Locator } from "playwright/test";
import { expect, test } from "./browser.test-utils";
import {
  mockDataExplorerApp,
  mockDefaultReadRows,
  mockExplorerShell,
  mockPaginatedReadRows,
  mockTableCatalog,
} from "./data-explorer.fixture";
import {
  mockApiManagedReadyConsole,
  mockDatabaseDetails,
  mockDatabases,
  mockInstanceCatalog,
  mockInstanceDetails,
  mockOverviewSupportData,
  mockReadyOnboarding,
  sampleDatabase,
  sampleInstance,
} from "./querylane-rpc.fixture";
import { mockRpc, waitForRpc } from "./rpc-network.test-utils";

const EXPLORER_URL_RE = /\/instances\/production\/databases\/appdb\/explorer/u;
const BILLING_SCHEMA_URL_RE = /[?&]schema=billing\b/u;
const TABLE_CATEGORY_URL_RE = /[?&]category=tables\b/u;
const ORDERS_NAME_URL_RE = /[?&]name=orders\b/u;

const ORDERS_HEADING_RE = /public\.orders/u;
const SORT_WITH_ONE_COLUMN_RE = /Sort 1/u;
const FILTER_BUTTON_NAME = /^Filter(?: \d+)?$/u;
const EMAIL_FILTER_OPTION_NAME = /^email /u;

const gotoExplorer = async (
  page: Parameters<typeof mockDataExplorerApp>[0],
  search = ""
) => {
  await mockDataExplorerApp(page);

  await page.goto(`/instances/production/databases/appdb/explorer${search}`);

  await expect(page).toHaveURL(EXPLORER_URL_RE);
};

test.beforeEach(async ({ page }) => {
  await mockOverviewSupportData(page);
});

test("data explorer: Lighthouse route covers manual accessibility contracts", {
  tag: ["@feat:data-explorer", "@a11y"],
}, async ({ checkAccessibility, page }) => {
  await gotoExplorer(page, "?schema=public&category=tables&name=orders");

  await expect(
    page.getByRole("heading", { name: ORDERS_HEADING_RE })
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

  await tabTo(objects.getByRole("button", { name: "customers" }));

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

test("data explorer: projecting visible columns keeps the sort but resets the row cursor", {
  tag: ["@feat:data-explorer", "@flow:query"],
}, async ({ page }) => {
  await mockExplorerShell(page);

  await mockTableCatalog(page);

  await mockPaginatedReadRows(page);

  await page.goto(
    "/instances/production/databases/appdb/explorer?schema=public&category=tables&name=orders"
  );

  await expect(page.getByText("ada@example.com")).toBeVisible();

  await page.getByRole("button", { name: "Sort" }).click();

  await page.getByText("Add sort column").click();

  const sorted = waitForRpc(page, "TableDataService/ReadRows");

  await page.getByRole("option", { name: "email" }).click();

  await expect(
    page.getByRole("button", { name: SORT_WITH_ONE_COLUMN_RE })
  ).toBeVisible();

  expect(await sorted).toMatchObject({
    orderBy: [{ column: "email", direction: "DIRECTION_ASC" }],
  });

  const next = waitForRpc(page, "TableDataService/ReadRows");

  await page.getByRole("button", { name: "Next page" }).click();

  await expect(page.getByText("grace@example.com")).toBeVisible();

  expect(await next).toMatchObject({ pageToken: "page-2" });

  await page.getByRole("button", { name: "Columns", exact: true }).click();

  await page.getByRole("checkbox", { name: "payload", exact: true }).click();

  const projection = waitForRpc(page, "TableDataService/ReadRows");

  await page
    .getByRole("switch", { name: "Fetch visible columns only" })
    .click();

  const request = await projection;

  expect(request).toMatchObject({
    orderBy: [{ column: "email", direction: "DIRECTION_ASC" }],
    selectedColumns: ["email", "id"],
  });

  expect(request.pageToken ?? "").toBe("");

  await expect(page.getByText("ada@example.com")).toBeVisible();
});

test("data explorer: switching schema clears stale table search state", {
  tag: ["@feat:data-explorer", "@flow:navigate"],
}, async ({ page }) => {
  await gotoExplorer(page, "?schema=public&category=tables&name=orders");

  await page
    .getByRole("complementary", { name: "Database objects" })
    .getByRole("button", { exact: true, name: "billing" })
    .click();

  await expect(page).toHaveURL(BILLING_SCHEMA_URL_RE);

  await expect(page).not.toHaveURL(TABLE_CATEGORY_URL_RE);

  await expect(page).not.toHaveURL(ORDERS_NAME_URL_RE);

  await expect(page.getByRole("heading", { name: "billing" })).toBeVisible();

  await expect(page.getByRole("cell", { name: "invoices" })).toBeVisible();
});

for (const { label, operator } of [
  { label: "Is one of", operator: "OPERATOR_IN" },
  { label: "Is not one of", operator: "OPERATOR_NOT_IN" },
]) {
  test(`data explorer: ${operator} filter tokens round-trip through the query`, async ({
    page,
  }) => {
    await gotoExplorer(page, "?schema=public&category=tables&name=orders");

    const filterButton = page.getByRole("button", { name: FILTER_BUTTON_NAME });

    await filterButton.click();

    await page.getByRole("combobox", { name: "Filter column" }).click();

    await page.getByRole("option", { name: EMAIL_FILTER_OPTION_NAME }).click();

    await page.getByRole("combobox", { name: "Filter operator" }).click();

    await page.getByRole("option", { name: label, exact: true }).click();

    const editor = page.getByRole("textbox", { name: "Filter values" });

    await editor.focus();

    await editor.evaluate((element) => {
      const data = new DataTransfer();

      data.setData("text/plain", "ada@example.com, grace@example.com");

      element.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: data,
        })
      );
    });

    const kept = editor.getByText("ada@example.com", { exact: true });
    const removed = editor.getByText("grace@example.com", { exact: true });

    await expect(kept).toBeVisible();

    await expect(removed).toBeVisible();

    await editor.press("End");

    await editor.press("Backspace");

    await expect(removed).toHaveCount(0);

    const filtered = waitForRpc(
      page,
      "TableDataService/ReadRows",
      ({ filter }) => filter !== undefined
    );

    await editor.press("Enter");

    expect(await filtered).toMatchObject({
      filter: {
        group: {
          children: [
            {
              predicate: {
                column: "email",
                operator,
                values: [{ stringValue: "ada@example.com" }],
              },
            },
          ],
        },
      },
    });

    await filterButton.click();

    await expect(kept).toBeVisible();
  });
}

test("data explorer distinguishes unenforced check constraints from unvalidated ones", async ({
  page,
}) => {
  await mockExplorerShell(page);

  await mockTableCatalog(page);

  await mockDefaultReadRows(page);

  await mockRpc(page, "TableService/ListTableConstraints", {
    constraints: [
      {
        columnNames: ["status"],
        constraintName: "orders_status_check",
        definition: "CHECK (status IN ('open', 'closed'))",
        isEnforced: false,
        isValidated: false,
        type: "CONSTRAINT_TYPE_CHECK",
      },
      {
        columnNames: ["status"],
        constraintName: "orders_legacy_status_check",
        definition: "CHECK (status <> 'deleted') NOT VALID",
        isEnforced: true,
        isValidated: false,
        type: "CONSTRAINT_TYPE_CHECK",
      },
    ],
  });

  await page.goto(
    "/instances/production/databases/appdb/explorer?schema=public&category=tables&name=orders&tab=constraints"
  );

  const unenforced = page.getByRole("row").filter({
    has: page.getByText("orders_status_check", { exact: true }),
  });

  await expect(
    unenforced.getByText("Not enforced", { exact: true })
  ).toBeVisible();

  await expect(
    unenforced.getByText("Not valid", { exact: true })
  ).toBeVisible();

  const legacy = page.getByRole("row").filter({
    has: page.getByText("orders_legacy_status_check", { exact: true }),
  });

  await expect(legacy.getByText("Not valid", { exact: true })).toBeVisible();

  await expect(legacy.getByText("Not enforced", { exact: true })).toHaveCount(
    0
  );
});

test("data explorer: SQL copy and row details resolve a truncated cell", {
  tag: ["@feat:data-explorer", "@flow:query"],
}, async ({ page }) => {
  await mockExplorerShell(page);

  await mockTableCatalog(page);

  await mockDefaultReadRows(page);

  await mockRpc(page, "TableDataService/ReadCellValue", {
    value: { value: { jsonValue: '{"preview":false,"full":true}' } },
  });

  await page.goto(
    "/instances/production/databases/appdb/explorer?schema=public&category=tables&name=orders"
  );

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: new URL(page.url()).origin,
  });

  await page
    .getByText("ada@example.com", { exact: true })
    .click({ button: "right" });

  const fullValue = waitForRpc(page, "TableDataService/ReadCellValue");

  await page.getByRole("menuitem", { name: "Copy row as INSERT" }).click();

  expect(await fullValue).toMatchObject({ fullValueToken: "payload-token-1" });

  await expect(
    page
      .getByRole("region", { name: "Notifications" })
      .getByText("Copied", { exact: true })
  ).toBeVisible();

  const sql = await page.evaluate(
    async () => await navigator.clipboard.readText()
  );

  expect(sql).toContain('INSERT INTO "public"."orders"');
  expect(sql).toContain("ada@example.com");
  expect(sql).toContain('{"preview":false,"full":true}');
  expect(sql).not.toContain('{"preview":true}');

  await page.getByRole("button", { name: "Expand row" }).first().click();

  await expect(page.getByRole("dialog")).toContainText("public.orders");

  await page
    .getByRole("button", { name: "Load full value for payload" })
    .click();

  await expect(page.getByRole("dialog")).toContainText('"full": true');
});

test("data explorer: stale catalog notices persist across schema navigation", {
  tag: ["@feat:data-explorer", "@flow:navigate"],
}, async ({ page }) => {
  await mockReadyOnboarding(page);

  await mockApiManagedReadyConsole(page);

  await mockInstanceCatalog(page, [sampleInstance]);

  await mockInstanceDetails(page, sampleInstance);

  await mockDatabases(page, [sampleDatabase]);

  await mockDatabaseDetails(page, sampleDatabase);

  await mockRpc(page, "SchemaService/ListSchemas", {
    nextPageToken: "",
    schemas: [
      {
        displayName: "public",
        isSystemSchema: false,
        name: "instances/production/databases/appdb/schemas/public",
        owner: "app_owner",
      },
      {
        displayName: "billing",
        isSystemSchema: false,
        name: "instances/production/databases/appdb/schemas/billing",
        owner: "billing_owner",
      },
    ],
    syncMetadata: { isStale: true, syncStatus: "CATALOG_SYNC_STATUS_SYNCING" },
  });

  await mockRpc(page, "SchemaService/ListSchemas", {
    nextPageToken: "",
    schemas: [
      {
        displayName: "public",
        isSystemSchema: false,
        name: "instances/production/databases/appdb/schemas/public",
        owner: "app_owner",
      },
      {
        displayName: "billing",
        isSystemSchema: false,
        name: "instances/production/databases/appdb/schemas/billing",
        owner: "billing_owner",
      },
    ],
    syncMetadata: { isStale: true, syncStatus: "CATALOG_SYNC_STATUS_SYNCING" },
  });

  await mockRpc(page, "SchemaService/GetSchema", {
    schema: {
      displayName: "public",
      isSystemSchema: false,
      name: "instances/production/databases/appdb/schemas/public",
      owner: "app_owner",
    },
  });

  await mockRpc(page, "ViewService/ListViews", {
    nextPageToken: "",
    views: [],
  });

  await mockRpc(page, "TableService/ListTables", {
    nextPageToken: "",
    syncMetadata: {
      syncError: "upstream unavailable",
      syncStatus: "CATALOG_SYNC_STATUS_ERROR",
    },
    tables: [],
  });

  await page.goto(
    "/instances/production/databases/appdb/explorer?schema=public"
  );

  await expect(
    page.getByText("Refreshing catalog. Showing cached results.").first()
  ).toBeVisible();

  await page
    .getByRole("complementary", { name: "Database objects" })
    .getByRole("button", { exact: true, name: "billing" })
    .click();

  await expect(page).toHaveURL(BILLING_SCHEMA_URL_RE);

  await expect(
    page.getByText("Refreshing catalog. Showing cached results.").first()
  ).toBeVisible();
});
