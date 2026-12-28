import { readFile, stat } from "node:fs/promises";
import type { Page } from "playwright/test";
import {
  dataViewerGrants,
  serveRestrictedConsole,
} from "../fixtures/permissions.fixture";
import { expect, test } from "./browser.test-utils";
import {
  mockDefaultReadRows,
  mockExplorerShell,
  mockPaginatedReadRows,
  mockTableCatalog,
  serveBinaryPreviews,
} from "./data-explorer.fixture";
import { mockOverviewSupportData } from "./querylane-rpc.fixture";
import {
  mockRpc,
  mockRpcError,
  mockRpcWith,
  waitForRpc,
} from "./rpc-network.test-utils";

const ORDERS =
  "/instances/production/databases/appdb/explorer?schema=public&category=tables&name=orders";

const allowClipboard = async (page: Page) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: new URL(page.url()).origin,
  });
};

test.beforeEach(async ({ page }) => {
  await mockOverviewSupportData(page);

  await mockExplorerShell(page);

  await mockTableCatalog(page);
});

test("data explorer: unfiltered rows load after a failed Columns lookup", {
  tag: ["@feat:data-explorer", "@flow:error"],
}, async ({ page }) => {
  const reads = await mockPaginatedReadRows(page);

  const message = "Column details unavailable";

  await mockRpcError({
    page,
    method: "TableService/ListTableColumns",
    message,
  });

  await page.goto(`${ORDERS}&tab=columns`);

  await expect(page.getByText(message).first()).toBeVisible();

  expect(reads).toHaveLength(0);

  await page.getByRole("tab", { name: "Data", exact: true }).click();

  await expect(
    page.getByText("ada@example.com", { exact: true })
  ).toBeVisible();

  expect(reads).toHaveLength(1);

  const refresh = waitForRpc(page, "TableDataService/ReadRows");

  await page.getByRole("button", { name: "Refresh rows" }).click();

  expect(await refresh).toMatchObject({
    name: "instances/production/databases/appdb/schemas/public/tables/orders",
  });
});

test("data explorer: SQL copy and row details resolve a truncated cell", {
  tag: ["@feat:data-explorer", "@flow:query"],
}, async ({ page }) => {
  await mockDefaultReadRows(page);

  await mockRpc(page, "TableDataService/ReadCellValue", {
    value: { value: { jsonValue: '{"preview":false,"full":true}' } },
  });

  await page.goto(ORDERS);

  await allowClipboard(page);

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

test("the drawer distinguishes withheld binary content from a real empty file", async ({
  page,
}) => {
  await serveBinaryPreviews(page);

  await serveRestrictedConsole(page, dataViewerGrants);

  await page.goto(ORDERS);

  await allowClipboard(page);

  const previousSql = "SELECT 1;";

  await page.evaluate(async (sql) => {
    await navigator.clipboard.writeText(sql);
  }, previousSql);

  await page
    .getByRole("gridcell", { name: "1", exact: true })
    .click({ button: "right" });

  await page.getByRole("menuitem", { name: "Copy row as INSERT" }).click();

  await expect(
    page
      .getByRole("region", { name: "Notifications" })
      .getByText("Couldn't copy the full value", { exact: true })
  ).toBeVisible();

  const clipboard = await page.evaluate(
    async () => await navigator.clipboard.readText()
  );

  expect(clipboard).toBe(previousSql);

  await page.getByRole("button", { name: "Expand row" }).click();

  const drawer = page.getByRole("dialog");

  await expect(
    drawer.getByRole("button", { name: "Download invoice" })
  ).toBeDisabled();

  await expect(
    drawer.getByRole("button", { name: "Copy invoice" })
  ).toBeDisabled();

  await expect(
    drawer.getByText("Preview only. The full value isn't available.")
  ).toBeVisible();

  const download = page.waitForEvent("download");

  await drawer.getByRole("button", { name: "Download empty_file" }).click();

  const file = await download;

  expect(file.suggestedFilename()).toContain("empty_file");

  const saved = await stat(await file.path());

  expect(saved.size).toBe(0);
});

test("a partial expansion keeps the original token for a full binary download", async ({
  page,
}) => {
  await serveBinaryPreviews(page, "invoice-token");

  const reads: unknown[] = [];

  await mockRpcWith(
    page,
    "TableDataService/ReadCellValue",
    ({ fullValueToken, maxBytes }) => {
      reads.push({ fullValueToken, maxBytes });

      return {
        value:
          maxBytes === "67108864"
            ? { value: { bytesValue: "AAEC/w==" } }
            : { truncated: true, value: { bytesValue: "AAE=" } },
      };
    }
  );

  await page.goto(ORDERS);

  await page.getByRole("button", { name: "Expand row" }).click();

  const drawer = page.getByRole("dialog");

  const expand = drawer.getByRole("button", {
    name: "Load full value for invoice",
  });

  await expand.click();

  await expect(expand).toBeHidden();

  await expect(
    drawer.getByText("Preview only. The value is too large to display in full.")
  ).toBeVisible();

  const save = drawer.getByRole("button", { name: "Download invoice" });

  await expect(save).toBeEnabled();

  const download = page.waitForEvent("download");

  await save.click();

  const file = await download;

  expect(await readFile(await file.path())).toEqual(
    Buffer.from([0, 1, 2, 255])
  );

  expect(reads).toEqual([
    { fullValueToken: "invoice-token", maxBytes: undefined },
    { fullValueToken: "invoice-token", maxBytes: "67108864" },
  ]);
});
