import { fromJsonString, toJson } from "@bufbuild/protobuf";
import { Code, ConnectError } from "@connectrpc/connect";
import { SchemaService } from "../../src/protogen/querylane/console/v1alpha1/schema_pb";
import {
  type ExecuteQueryRequest,
  ExecuteQueryRequestSchema,
  ExecuteQueryResponseSchema,
  SQLService,
} from "../../src/protogen/querylane/console/v1alpha1/sql_pb";
import { EXPLAIN_ANALYZE_FIXTURE } from "../../src/test/fixtures/explain-plan-fixture";
import { workbenchQueryResponses } from "../../src/test/fixtures/sql-workbench-fixtures";
import {
  DATABASE_URL,
  mockConsoleResources,
} from "../visual/console-resource-fixtures";
import { connectStreamBody } from "../visual/serve-service";
import { expect, softScreenshot, test } from "./base";
import { mockRpc } from "./helpers";
import { readRpcRequestBody } from "./read-rpc-request-body";

const SHIPMENTS_NODE_NAME = /^(?:Inspect )?Seq Scan\b.*\bshipments\b/u;

const CONNECT_ENVELOPE_HEADER_BYTES = 5;
const RUN_BUTTON_NAME_RE = /^Run/u;
const DEFAULT_SCHEMA_NAME_RE = /^Default schema/u;

test("manual save recovers an empty workbench after a transient storage read failure", async ({
  page,
}) => {
  await mockConsoleResources(page);
  await mockRpc(page, "SQLService/ValidateQuery", {});
  const failFirstRead = await page.addInitScript(() => {
    const readLocal = localStorage.getItem.bind(localStorage);
    const readSession = sessionStorage.getItem.bind(sessionStorage);
    let blocked = true;
    Storage.prototype.getItem = function getItem(this: Storage, key: string) {
      if (this === sessionStorage) {
        return readSession(key);
      }
      if (blocked && key === "querylane.sql-workbench.v1") {
        blocked = false;
        throw new DOMException("Storage temporarily blocked", "SecurityError");
      }
      return readLocal(key);
    };
  });
  await page.goto(`${DATABASE_URL}/workbench`);
  await failFirstRead.dispose();
  const editor = page.getByRole("textbox", { name: "SQL editor" });
  const badge = page.getByRole("status").filter({ hasText: "In memory only" });
  await expect(badge).toBeVisible();
  await editor.fill("SELECT 205 AS recovered;");
  await page.getByRole("button", { name: "Save query" }).click();
  const dialog = page.getByRole("dialog", { name: "Save query" });
  await dialog.getByRole("textbox", { name: "Name" }).fill("Recovered query");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Query saved", { exact: true })).toBeVisible();
  await expect(badge).toBeHidden();
  await page.reload();
  await expect(editor).toContainText("SELECT 205 AS recovered;");
  await expect(
    page.getByRole("tab", { name: "Recovered query" })
  ).toBeVisible();
});

test("ordinary SQL storage failure warns and recovery preserves the newest draft", async ({
  page,
  checkAccessibility,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });
  await mockConsoleResources(page);
  await mockRpc(page, "SQLService/ValidateQuery", {});
  await page.goto(`${DATABASE_URL}/workbench`);
  const editor = page.getByRole("textbox", { name: "SQL editor" });
  await editor.fill("SELECT 1;");
  const previousBytes = await page.evaluate(() => {
    globalThis.dispatchEvent(new Event("pagehide"));
    return localStorage.getItem("querylane.sql-workbench.v1");
  });
  expect(previousBytes).not.toBeNull();

  // Fill unmodified Chromium localStorage to its actual native quota so the
  // next SQL workbench write hits a real browser QuotaExceededError.
  const quotaHit = await page.evaluate(() => {
    const fillerKey = "__e2e_quota_filler__";
    const maxFillerChars = 20 * 1024 * 1024;
    function tryWriteFiller(candidate: string): boolean {
      try {
        localStorage.setItem(fillerKey, candidate);
        return true;
      } catch (error) {
        if (
          error instanceof DOMException &&
          error.name === "QuotaExceededError"
        ) {
          return false;
        }
        throw error;
      }
    }

    let filler = "";
    let chunkSize = 1024 * 1024;
    let reachedQuota = false;
    while (chunkSize >= 16 && filler.length <= maxFillerChars) {
      const candidate = filler + "x".repeat(chunkSize);
      if (tryWriteFiller(candidate)) {
        filler = candidate;
      } else {
        reachedQuota = true;
        chunkSize = Math.floor(chunkSize / 2);
      }
    }
    return reachedQuota;
  });
  expect(quotaHit).toBe(true);

  await editor.fill(
    "SELECT 2 AS unsaved_draft_exceeding_remaining_browser_storage_quota;"
  );
  const warning = page.getByText("SQL changes are only stored in memory", {
    exact: true,
  });
  const inMemoryBadge = page.getByRole("status").filter({
    hasText: "In memory only",
  });
  await expect(warning).toBeVisible();
  await expect(inMemoryBadge).toBeVisible();
  await expect(
    page.getByText(
      "Keep this browser tab open and copy your SQL elsewhere. Browser storage is full — clear query history or close unused query tabs to save again.",
      { exact: true }
    )
  ).toBeVisible();
  await checkAccessibility();

  // Dismissing the toast keeps the inline In memory only indicator visible and
  // lets the next failed save surface the warning again instead of going silent.
  await page.getByRole("button", { name: "Dismiss notification" }).click();
  await expect(warning).toBeHidden();
  await expect(inMemoryBadge).toBeVisible();

  await editor.fill(
    "SELECT 25 AS newer_unsaved_draft_still_exceeding_browser_storage_quota;"
  );
  const rejectedBytes = await page.evaluate(() => {
    globalThis.dispatchEvent(new Event("pagehide"));
    return localStorage.getItem("querylane.sql-workbench.v1");
  });
  expect(rejectedBytes).toBe(previousBytes);
  await expect(warning).toBeVisible();
  await expect(warning).toHaveCount(1);
  await expect(inMemoryBadge).toBeVisible();

  await page.getByRole("button", { name: "Save query" }).click();
  const dialog = page.getByRole("dialog", { name: "Save query" });
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Query saved", { exact: true })).toBeHidden();
  await expect(inMemoryBadge).toBeVisible();

  await editor.fill("SELECT 3 AS recovered_draft_saved_after_freeing_storage;");
  await page.evaluate(() => {
    localStorage.removeItem("__e2e_quota_filler__");
    globalThis.dispatchEvent(new Event("pagehide"));
  });
  await expect(warning).toBeHidden();
  await expect(inMemoryBadge).toBeHidden();
  await page.reload();
  await expect(editor).toContainText(
    "SELECT 3 AS recovered_draft_saved_after_freeing_storage;"
  );
  // captureException reports the handled QuotaExceededError once per episode
  // via globalThis.reportError; no other page errors may occur.
  expect(pageErrors).toHaveLength(1);
  expect(pageErrors[0]).toContain("exceeded the quota");
});

test("storage quota keeps rejected SQL work intact and warns that new drafts are in memory", async ({
  page,
}) => {
  const raw = JSON.stringify({ version: 0, state: { workspaces: "broken" } });
  await mockConsoleResources(page);
  await page.addInitScript((value) => {
    const writers = new Map<Storage, Storage["setItem"]>([
      [localStorage, localStorage.setItem.bind(localStorage)],
      [sessionStorage, sessionStorage.setItem.bind(sessionStorage)],
    ]);
    function writeWithRecoveryQuota(this: Storage, name: string, text: string) {
      if (name.endsWith(".recovery")) {
        throw new DOMException("Storage quota exceeded", "QuotaExceededError");
      }
      const write = writers.get(this);
      if (!write) {
        throw new Error("Unexpected storage instance");
      }
      write(name, text);
    }
    Storage.prototype.setItem = writeWithRecoveryQuota;
    localStorage.setItem("querylane.sql-workbench.v1", value);
  }, raw);
  await page.goto(`${DATABASE_URL}/workbench`);
  await expect(
    page.getByText("SQL changes are only stored in memory", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "In memory only" })
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "SQL editor" })
    .fill("SELECT 'keep this draft';");
  const stored = await page.evaluate(() => {
    globalThis.dispatchEvent(new Event("pagehide"));
    return localStorage.getItem("querylane.sql-workbench.v1");
  });
  expect(stored).toBe(raw);
  await softScreenshot(page, "sql-workbench-storage-quota");
});

test("invalid saved SQL work stays recoverable after creating a new draft", async ({
  page,
}) => {
  const raw = JSON.stringify({
    version: 0,
    state: { workspaces: "broken", history: {}, savedQueries: {} },
  });
  await mockConsoleResources(page);
  await page.addInitScript((value) => {
    localStorage.setItem("querylane.sql-workbench.v1", value);
  }, raw);
  await page.goto(`${DATABASE_URL}/workbench`);
  await expect(
    page.getByText("Saved SQL work could not be loaded", { exact: true })
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "SQL editor" })
    .fill("SELECT 'new draft';");
  await expect
    .poll(() =>
      page.evaluate(() =>
        localStorage.getItem("querylane.sql-workbench.v1.recovery")
      )
    )
    .toBe(raw);
});

for (const routeName of ["workbench", "sql"]) {
  test(`${routeName} keeps its URL and runs queries in the current workbench`, async ({
    page,
  }) => {
    await mockConsoleResources(page);
    await mockRpc(page, "SQLService/ValidateQuery", {});
    const executions: ExecuteQueryRequest[] = [];
    await page.route(
      `**/${SQLService.typeName}/${SQLService.method.executeQuery.name}`,
      async (route) => {
        const body = route.request().postDataBuffer();
        if (!body) {
          throw new Error("Expected a framed SQL execution request");
        }
        executions.push(
          fromJsonString(
            ExecuteQueryRequestSchema,
            body.subarray(CONNECT_ENVELOPE_HEADER_BYTES).toString("utf8")
          )
        );
        await route.fulfill({
          body: connectStreamBody(
            workbenchQueryResponses().map((message) =>
              toJson(ExecuteQueryResponseSchema, message)
            )
          ),
          contentType: "application/connect+json",
        });
      }
    );
    const url = `${DATABASE_URL}/${routeName}`;
    await page.goto(url);
    const limit = page.getByRole("combobox", {
      name: "Row limit",
      exact: true,
    });
    await expect(limit).toContainText("1,000 rows");
    await limit.click();
    await page.getByRole("option", { name: "5,000 rows", exact: true }).click();
    await expect(limit).toContainText("5,000 rows");
    await expect(limit).toBeFocused();
    const editor = page.getByRole("textbox", { name: "SQL editor" });
    await editor.fill("SELECT ref, carrier, eta FROM shipping.shipments;");
    // Unlike the retired editor, the shipped workbench exposes its working
    // formatter and execution menu. The catalog also lives in the shell rail.
    await expect(
      page.getByRole("button", { name: "Format", exact: true })
    ).toBeEnabled();
    await expect(
      page.getByRole("button", { name: "More ways to run" })
    ).toBeEnabled();
    await expect(
      page.getByRole("complementary", { name: "Database objects" })
    ).toBeVisible();
    await page.getByRole("button", { name: RUN_BUTTON_NAME_RE }).click();
    await expect(
      page.getByText("ML-2026-048292", { exact: true })
    ).toBeVisible();
    await expect(page.getByText("2 rows", { exact: true })).toBeVisible();
    expect(executions).toEqual([expect.objectContaining({ rowLimit: 5000 })]);
    await expect(page).toHaveURL(url);
    await softScreenshot(page, `${routeName}-current-workbench`);
  });
}

test("workbench recovers from an error and inspects the live execution plan", async ({
  page,
  checkAccessibility,
}) => {
  await mockConsoleResources(page);
  await mockRpc(page, "SQLService/ValidateQuery", {});
  let requests = 0;
  await page.route(
    `**/${SQLService.typeName}/${SQLService.method.executeQuery.name}`,
    async (route) => {
      requests += 1;
      await route.fulfill({
        body:
          requests === 1
            ? connectStreamBody(
                [],
                new ConnectError("query connection interrupted", Code.Aborted)
              )
            : connectStreamBody(
                workbenchQueryResponses({ truncated: true }).map((message) =>
                  toJson(ExecuteQueryResponseSchema, message)
                )
              ),
        contentType: "application/connect+json",
      });
    }
  );
  await mockRpc(page, "SQLService/ExplainQuery", {
    plan: EXPLAIN_ANALYZE_FIXTURE,
  });
  const url = `${DATABASE_URL}/workbench`;
  await page.goto(url);
  await page
    .getByRole("textbox", { name: "SQL editor" })
    .fill("SELECT * FROM shipping.shipments;");
  await page.getByRole("button", { name: RUN_BUTTON_NAME_RE }).click();
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByText("ML-2026-048292", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Stopped at the 1,000 row limit", { exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "More ways to run" }).click();
  await page.getByRole("menuitem", { name: "Explain analyze" }).click();
  await expect(
    page.getByRole("tab", { name: "Map", exact: true })
  ).toHaveAttribute("aria-selected", "true");
  await page
    .getByRole("button", { name: SHIPMENTS_NODE_NAME, exact: true })
    .click();
  const inspector = page.getByRole("complementary", {
    name: "Plan node details",
  });
  await expect(
    inspector.getByText("100× more rows", { exact: true })
  ).toBeVisible();
  await expect(
    inspector.getByText("(status = 'customs_hold'::text)", { exact: true })
  ).toBeVisible();
  await page.getByRole("tab", { name: "Operators", exact: true }).click();
  await page.getByRole("button", { name: "Collapse Hash Join branch" }).click();
  await expect(
    page.getByRole("button", {
      name: SHIPMENTS_NODE_NAME,
      exact: true,
    })
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Find hotspot" }).click();
  await expect(
    page.getByRole("button", {
      name: SHIPMENTS_NODE_NAME,
      exact: true,
    })
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("combobox", { name: "Plan metric" }).click();
  await page
    .getByRole("option", { name: "Shared buffers", exact: true })
    .click();
  await expect(
    page.getByRole("columnheader", { name: "Shared blocks" })
  ).toBeVisible();
  await checkAccessibility();
  const workSelector = page.getByRole("button", {
    name: "Inspect self work distribution",
  });
  await workSelector.focus();
  await workSelector.press("Enter");
  const smallOperation = page.getByRole("menuitemradio", {
    name: "Inspect work for Hash: 15 ms",
  });
  await expect(smallOperation).toBeVisible();
  await checkAccessibility();
  await softScreenshot(page, "workbench-self-work-menu");
  await smallOperation.click();
  await expect(
    inspector.getByRole("heading", { name: "Hash", exact: true })
  ).toBeVisible();
  await expect(workSelector).toBeFocused();
  await page.getByRole("tab", { name: "Timing", exact: true }).click();
  const work = page.getByRole("list", { name: "Operator work" });
  await expect(work.getByRole("listitem").first()).toContainText(
    "Seq Scan on shipments"
  );
  await checkAccessibility();
  const search = page.getByRole("searchbox", { name: "Search plan operators" });
  await search.fill("shipment_items");
  await page
    .getByRole("list", { name: "Matching operators" })
    .getByRole("button")
    .click();
  await expect(
    inspector.getByRole("heading", { name: "Index Scan", exact: true })
  ).toBeVisible();
  await search.fill("");
  await page.getByRole("button", { name: "Plan findings" }).click();
  await checkAccessibility();
  await page
    .getByRole("menuitem", { name: "Sort spilled to disk Sort", exact: true })
    .click();
  await expect(
    inspector.getByRole("heading", { name: "Sort", exact: true })
  ).toBeVisible();
  await expect(page).toHaveURL(url);
  await softScreenshot(page, "workbench-plan-inspector");
});

test("phone navigation dismisses the sidebar and plan focus restores keyboard focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockConsoleResources(page);
  await mockRpc(page, "SQLService/ValidateQuery", {});
  await mockRpc(page, "SQLService/ExplainQuery", {
    plan: EXPLAIN_ANALYZE_FIXTURE,
  });
  await page.goto(DATABASE_URL);
  await page.getByRole("button", { name: "Open navigation menu" }).click();
  await page
    .getByRole("link", { name: "SQL workbench", exact: true })
    .press("Enter");
  await expect(page).toHaveURL(`${DATABASE_URL}/workbench`);
  await expect(page.getByRole("dialog", { name: "Sidebar" })).toBeHidden();
  await page
    .getByRole("textbox", { name: "SQL editor" })
    .fill("SELECT * FROM shipping.shipments;");
  await page.getByRole("button", { name: "More ways to run" }).click();
  await page.getByRole("menuitem", { name: "Explain analyze" }).click();
  await page.getByRole("button", { name: "Focus plan" }).click();
  const map = page.getByRole("region", { name: "Plan map" });
  const operation = page.getByRole("button", {
    name: SHIPMENTS_NODE_NAME,
    exact: true,
  });
  await expect
    .poll(async () => {
      const bounds = await map.boundingBox();
      const node = await operation.boundingBox();
      return (
        bounds &&
        node &&
        node.x >= bounds.x &&
        node.x + node.width <= bounds.x + bounds.width
      );
    })
    .toBe(true);
  await page.getByRole("button", { name: "Fit", exact: true }).click();
  await expect
    .poll(async () => {
      const bounds = await map.boundingBox();
      return await map.getByRole("button").evaluateAll(
        (elements, viewport) =>
          elements.every((element) => {
            const rect = element.getBoundingClientRect();
            return (
              viewport !== null &&
              rect.left >= viewport.x &&
              rect.right <= viewport.x + viewport.width &&
              rect.top >= viewport.y &&
              rect.bottom <= viewport.y + viewport.height
            );
          }),
        bounds
      );
    })
    .toBe(true);
  await operation.click();
  await expect(
    page
      .getByRole("complementary", { name: "Plan node details" })
      .getByRole("heading", { name: "Seq Scan" })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Focus plan" })).toBeFocused();
});

test("schema search retries its failed query and applies context without executing SQL", async ({
  page,
  checkAccessibility,
}) => {
  await mockConsoleResources(page);
  const filters: string[] = [];
  let executions = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/ExecuteQuery")) {
      executions += 1;
    }
  });
  await page.route(
    `**/${SchemaService.typeName}/${SchemaService.method.listSchemas.name}`,
    async (route) => {
      const request = readRpcRequestBody(route.request().postDataJSON());
      if (request["pageSize"] !== 50) {
        await route.fallback();
        return;
      }
      const filter =
        typeof request["filter"] === "string" ? request["filter"] : "";
      filters.push(filter);
      if (filters.length === 2) {
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            code: "unavailable",
            message: "Schema search temporarily unavailable",
          }),
        });
        return;
      }
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          schemas: [
            {
              name: `${DATABASE_URL.slice(1)}/schemas/public`,
              displayName: "public",
              isSystemSchema: false,
            },
          ],
        }),
      });
    }
  );
  await page.goto(`${DATABASE_URL}/workbench`);
  const trigger = page.getByRole("button", { name: DEFAULT_SCHEMA_NAME_RE });
  await trigger.click();
  const search = page.getByRole("combobox", { name: "Search schemas…" });
  const popup = page.getByRole("dialog").filter({ has: search });
  await expect(
    popup.getByRole("option", { name: "public", exact: true })
  ).toBeVisible();
  await search.fill("public");
  await expect(
    popup.getByRole("status", { name: "Schema search status" })
  ).toHaveText("Couldn't load schemas.");
  await popup.getByRole("button", { name: "Retry schema search" }).click();
  await expect(
    popup.getByRole("status", { name: "Schema search status" })
  ).toHaveText("1 schema loaded.");
  await checkAccessibility();
  await popup.getByRole("option", { name: "public", exact: true }).click();
  await expect(popup).not.toBeVisible();
  await expect(trigger).toContainText("public");
  await expect(trigger).toBeFocused();
  expect(filters).toEqual(["", 'name:"public"', 'name:"public"']);
  expect(executions).toBe(0);
});
