import { fromJsonString, toJson } from "@bufbuild/protobuf";
import type { Locator, Page } from "playwright/test";
import {
  ExecuteQueryResponseSchema,
  SQLService,
} from "../../src/protogen/querylane/console/v1alpha1/sql_pb";
import {
  type ReadRowsRequest,
  ReadRowsRequestSchema,
  RowOrder_Direction,
  TableDataService,
} from "../../src/protogen/querylane/console/v1alpha1/table_data_pb";
import {
  busyActivity,
  designExtensions,
  queryInsights,
} from "../../src/test/fixtures/console-resource-fixtures";
import {
  changeLogPartitionsSchema,
  customersSchema,
  MATERIALIZED_VIEW_SCHEMA,
} from "../../src/test/fixtures/data-explorer-surface-fixtures";
import {
  accessMapFixture,
  ROLES_TABLE_ROLES,
  roleDetailFixture,
} from "../../src/test/fixtures/role-fixtures";
import { workbenchQueryResponses } from "../../src/test/fixtures/sql-workbench-fixtures";
import {
  ACTIVITY_URL,
  DATABASE_URL,
  EXTENSIONS_URL,
  INSTANCE_URL,
  mockConsoleResources,
} from "../visual/console-resource-fixtures";
import {
  explorerUrl,
  mockExplorerSurfaces,
  tableUrl,
} from "../visual/data-explorer-surface-fixtures";
import {
  DATA_GRID_TABLE_URL,
  mockDataGridExplorer,
} from "../visual/data-grid-fixtures";
import { mockRolesScreen } from "../visual/role-fixtures";
import { connectStreamBody } from "../visual/serve-service";
import { expect, test } from "./base";
import { mockRpc } from "./helpers";

const RUN_BUTTON = /^Run/u;
const AVAILABLE_EXTENSIONS_TAB = /^Available/u;
const USERS_FILTER = /^Users(?: |$)/u;
const GRID_COLUMN_OPTIONS = /^Open options for column/u;
const SORTABLE_HEADER = /, (?:not sorted|sorted ascending|sorted descending)$/u;
const MOVE_COLUMN_FORWARD = /^Move .* (?:right|down)$/u;

interface ColumnJourney {
  afterReload?: () => Promise<void>;
  /** Only the Data Explorer row grid keeps a "Manage columns" popover. */
  columnsPopover?: boolean;
  index?: number;
  key: string;
  metadataSort?: string;
  openView?: () => Promise<void>;
  role?: "table" | "grid";
  skipNavigation?: boolean;
  url: string;
}

async function expectBookmarkedSorting(
  page: Page,
  key: string,
  metadataSort: string | undefined
) {
  const parameter = metadataSort === undefined ? "listSort" : "sort";
  const expected = metadataSort ?? expect.stringContaining(key);
  await expect
    .poll(() => new URL(page.url()).searchParams.get(parameter) ?? "")
    .toEqual(expected);
}

async function bookmarkColumns(
  page: Page,
  {
    key,
    metadataSort,
    url,
    index = 0,
    role = "table",
    columnsPopover = false,
    afterReload,
    skipNavigation = false,
    openView,
  }: ColumnJourney
) {
  if (!skipNavigation) {
    await page.goto(url);
  }
  await openView?.();
  const table = page.getByRole(role).nth(index);
  const headers = table.getByRole("columnheader");
  await expect(headers.first()).toBeVisible();
  const count = await headers.count();
  expect(count).toBeGreaterThan(1);
  const original = new URL(page.url());
  const defaultHeaders = await headers.allTextContents();
  if (role === "grid") {
    await table
      .getByRole("button", { name: GRID_COLUMN_OPTIONS })
      .first()
      .click();
    await page
      .getByRole("menuitemcheckbox", { name: "Sort descending", exact: true })
      .click();
  } else {
    await table
      .getByRole("button", {
        name: SORTABLE_HEADER,
      })
      .first()
      .click();
  }
  await expectBookmarkedSorting(page, key, metadataSort);
  expect(new URL(page.url()).pathname).toBe(original.pathname);
  for (const [name, value] of original.searchParams) {
    expect(new URL(page.url()).searchParams.get(name)).toBe(value);
  }
  if (!columnsPopover) {
    await expectEveryListColumn(page, {
      afterReload,
      defaultHeaders,
      headers,
      key,
      metadataSort,
      openView,
    });
    return table;
  }
  const control = page
    .getByRole("button", { name: "Columns", exact: true })
    .nth(index);
  await control.click();
  await page
    .getByRole("dialog", { name: "Manage columns" })
    .getByRole("button", { name: MOVE_COLUMN_FORWARD })
    .first()
    .click();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("columnOrder") ?? "")
    .toContain(key);
  await expect
    .poll(
      async () =>
        JSON.stringify(await headers.allTextContents()) !==
        JSON.stringify(defaultHeaders)
    )
    .toBe(true);
  const option = page
    .getByRole("dialog", { name: "Manage columns" })
    .getByRole("checkbox")
    .and(page.locator(':not([aria-disabled="true"]):not(:disabled)'))
    .first();
  await expect(option).toBeEnabled();
  await option.click();
  await page.keyboard.press("Escape");
  await expect(headers).toHaveCount(count - 1);
  const chosenHeaders = await headers.allTextContents();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("columns") ?? "")
    .toContain(key);
  await page.reload();
  await openView?.();
  await afterReload?.();
  await expect(headers).toHaveCount(count - 1);
  await expect.poll(() => headers.allTextContents()).toEqual(chosenHeaders);
  await expect
    .poll(() => new URL(page.url()).searchParams.get("listSort") ?? "")
    .toContain(key);
  await control.click();
  await page
    .getByRole("button", { name: "Reset columns", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect
    .poll(() => new URL(page.url()).searchParams.get("columnOrder") ?? "")
    .not.toContain(key);
  await expect(headers).toHaveCount(count);
  await expect.poll(() => headers.allTextContents()).toEqual(defaultHeaders);
  await expect
    .poll(() => new URL(page.url()).searchParams.get("columns") ?? "")
    .not.toContain(key);
  return table;
}

// Lists have no column selector: every column renders, a stale `columns`
// bookmark is ignored, and the sort still survives a reload.
async function expectEveryListColumn(
  page: Page,
  {
    afterReload,
    defaultHeaders,
    headers,
    key,
    metadataSort,
    openView,
  }: {
    afterReload?: (() => Promise<void>) | undefined;
    defaultHeaders: string[];
    headers: Locator;
    key: string;
    metadataSort?: string | undefined;
    openView?: (() => Promise<void>) | undefined;
  }
) {
  await expect(
    page.getByRole("button", { name: "Columns", exact: true })
  ).toHaveCount(0);
  const bookmark = new URL(page.url());
  bookmark.searchParams.set("columns", JSON.stringify({ [key]: ["name"] }));
  await page.goto(bookmark.toString());
  await openView?.();
  await afterReload?.();
  await expect(headers).toHaveCount(defaultHeaders.length);
  await expect.poll(() => headers.allTextContents()).toEqual(defaultHeaders);
  await expectBookmarkedSorting(page, key, metadataSort);
}

for (const entry of [
  { key: "instance-applications", url: INSTANCE_URL },
  {
    key: "instance-databases",
    metadataSort: "name:asc",
    url: INSTANCE_URL,
    index: 1,
  },
  {
    key: "instance-activity-sessions",
    url: ACTIVITY_URL,
  },
  {
    key: "database-top-queries",
    url: DATABASE_URL,
  },
  {
    key: "database-extensions",
    url: EXTENSIONS_URL,
  },
]) {
  test(`bookmarked columns: ${entry.key}`, async ({ page }) => {
    await mockConsoleResources(page, {
      activity: busyActivity,
      queryInsights: queryInsights(),
      extensions: designExtensions,
    });
    const openView =
      entry.key === "database-top-queries"
        ? async () => {
            await page
              .getByRole("button", { name: "Insights", exact: true })
              .click();
          }
        : undefined;
    const table = await bookmarkColumns(page, {
      ...entry,
      ...(openView ? { openView } : {}),
    });
    await expect(table).toBeVisible();
  });
}

for (const tab of ["columns", "keys", "indexes", "constraints"]) {
  test(`bookmarked columns: table ${tab}`, async ({ page }) => {
    await mockExplorerSurfaces(page, { schemas: [customersSchema()] });
    const table = await bookmarkColumns(page, {
      key: `data-explorer-table-${tab}`,
      url: tableUrl("public", "customers", tab),
    });
    await expect(table).toBeVisible();
  });
}

test("bookmarked columns: partitions", async ({ page }) => {
  const schema = changeLogPartitionsSchema();
  await mockExplorerSurfaces(page, { schemas: [schema] });
  const table = await bookmarkColumns(page, {
    key: "table-partitions",
    url: tableUrl(schema.name, "change_log", "partitions"),
  });
  await expect(table).toBeVisible();
});
test("bookmarked columns: schema objects", async ({ page }) => {
  await mockExplorerSurfaces(page, { schemas: [customersSchema()] });
  const table = await bookmarkColumns(page, {
    key: "schema-objects",
    url: explorerUrl({ schema: "public" }),
  });
  await expect(table).toBeVisible();
});

test("bookmarked columns: roles", async ({ page }) => {
  await mockRolesScreen(page, accessMapFixture({ roles: ROLES_TABLE_ROLES }));
  const table = await bookmarkColumns(page, {
    key: "instance-roles",
    metadataSort: "roleName:desc",
    url: "/instances/production/roles",
  });
  await expect(table).toBeVisible();
});

for (const reach of ["direct", "owns"]) {
  test(`bookmarked columns: role ${reach}`, async ({ page }) => {
    await mockRolesScreen(page, roleDetailFixture());
    const suffix =
      reach === "owns"
        ? "&grantsReach=owns"
        : "&grantsSchema=public&grantsType=tables";
    const table = await bookmarkColumns(page, {
      key: reach === "owns" ? "role-owned-objects" : "role-grants-objects",
      url: `/instances/production/roles/app_user?tab=grants${suffix}`,
    });
    await expect(table).toBeVisible();
  });
}

for (const [index, key] of [
  "admin-replicas",
  "admin-job-queue",
  "admin-catalog-sync",
  "admin-storage",
].entries()) {
  test(`bookmarked columns: ${key}`, async ({ page }) => {
    await mockConsoleResources(page);
    await mockRpc(page, "AdminService/ListReplicas", { replicas: [] });
    await mockRpc(page, "AdminService/ListAdminRunnerExecutions", {
      executions: [],
    });
    await mockRpc(page, "AdminService/ListCatalogSyncStates", {
      catalogSyncStates: [],
    });
    await mockRpc(page, "AdminService/GetMetricsStorageStats", {
      sampleTables: [],
    });
    const table = await bookmarkColumns(page, { key, url: "/admin", index });
    await expect(table).toBeVisible();
  });
}

test("bookmarked columns: table data", async ({ page }) => {
  await mockDataGridExplorer(page);
  const requests: ReadRowsRequest[] = [];
  await page.route(
    `**/${TableDataService.typeName}/${TableDataService.method.readRows.name}`,
    async (rpc) => {
      requests.push(
        fromJsonString(ReadRowsRequestSchema, rpc.request().postData() ?? "{}")
      );
      await rpc.fallback();
    }
  );
  const table = await bookmarkColumns(page, {
    key: "table-data:",
    url: DATA_GRID_TABLE_URL,
    role: "grid",
    columnsPopover: true,
  });
  await expect(table).toBeVisible();
  expect(
    requests.some((request) =>
      request.orderBy.some(
        (order) => order.direction === RowOrder_Direction.DESC
      )
    )
  ).toBe(true);
});

test("bookmarked columns: materialized view data", async ({ page }) => {
  await mockExplorerSurfaces(page, { schemas: [MATERIALIZED_VIEW_SCHEMA] });
  const table = await bookmarkColumns(page, {
    key: "table-data:",
    url: explorerUrl({
      category: "views",
      name: "customer_success_daily_rollups",
      schema: "public",
    }),
    role: "grid",
    columnsPopover: true,
  });
  await expect(table).toBeVisible();
});

for (const route of ["sql", "workbench"]) {
  test(`bookmarked columns: ${route} results do not execute on sort or reload`, async ({
    page,
  }) => {
    await mockConsoleResources(page);
    await mockRpc(page, "SQLService/ValidateQuery", {});
    let executions = 0;
    await page.route(
      `**/${SQLService.typeName}/${SQLService.method.executeQuery.name}`,
      async (rpc) => {
        executions += 1;
        await rpc.fulfill({
          body: connectStreamBody(
            workbenchQueryResponses().map((message) =>
              toJson(ExecuteQueryResponseSchema, message)
            )
          ),
          contentType: "application/connect+json",
        });
      }
    );
    const url = `${DATABASE_URL}/${route}`;
    await page.goto(url);
    await page
      .getByRole("textbox", { name: "SQL editor" })
      .fill("SELECT ref, carrier, eta FROM shipping.shipments;");
    await page.getByRole("button", { name: RUN_BUTTON }).click();
    await expect(
      page.getByText("ML-2026-048292", { exact: true })
    ).toBeVisible();
    // Reload restores the saved draft, never its previous execution or results.
    const run = async () => {
      await expect(
        page.getByRole("button", { name: RUN_BUTTON })
      ).toBeEnabled();
      await page.getByRole("button", { name: RUN_BUTTON }).click();
      await expect(
        page.getByRole("grid").getByRole("row").nth(1)
      ).toBeVisible();
    };
    // Keep the existing result for the first action, rather than executing from a URL.
    await bookmarkColumns(page, {
      key: "sql-results",
      url: page.url(),
      role: "grid",
      afterReload: run,
      skipNavigation: true,
    });
    expect(executions).toBe(2);
  });
}

for (const width of [390, 320]) {
  test(`extension list keeps every column at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await mockConsoleResources(page, { extensions: designExtensions });
    await page.goto(EXTENSIONS_URL);
    await expect(
      page.getByRole("tab", { name: AVAILABLE_EXTENSIONS_TAB })
    ).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByRole("columnheader", { name: "Description", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Columns", exact: true })
    ).toHaveCount(0);
  });
}

test("role filters retain bookmarked sorting and column order", async ({
  page,
}) => {
  await mockRolesScreen(page, accessMapFixture({ roles: ROLES_TABLE_ROLES }));
  const order = JSON.stringify({
    "instance-roles": ["connLimit", "roleName", "login"],
  });
  const sorting = JSON.stringify({
    "instance-roles": [{ id: "roleName", desc: true }],
  });
  await page.goto(
    `/instances/production/roles?columnOrder=${encodeURIComponent(order)}&listSort=${encodeURIComponent(sorting)}`
  );
  await page.getByRole("button", { name: "Type", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: USERS_FILTER }).click();
  await page.keyboard.press("Escape");
  await expect
    .poll(() => new URL(page.url()).searchParams.get("type"))
    .toBe("login");
  expect(new URL(page.url()).searchParams.get("columnOrder")).toBe(order);
  expect(new URL(page.url()).searchParams.get("listSort")).toBe(sorting);
  await expect(
    page.getByRole("table").getByRole("columnheader").first()
  ).toContainText("Conn limit");
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(
    page.getByRole("textbox", { name: "Search roles…", exact: true })
  ).toBeInViewport({ ratio: 1 });
});
