import { Code, ConnectError } from "@connectrpc/connect";
import { EXPLAIN_ANALYZE_FIXTURE } from "../fixtures/explain-plan.fixture";
import {
  readWorkbenchExecution,
  workbenchQueryMessages,
} from "../fixtures/sql-workbench.fixture";
import { connectStreamResponse } from "../visual/connect-rpc.test-utils";
import {
  DATABASE_URL,
  mockConsoleResources,
} from "../visual/console/console-resource.fixture";
import { expect, test } from "./browser.test-utils";
import {
  mockRpc,
  mockRpcResponse,
  mockRpcStream,
} from "./rpc-network.test-utils";

const SHIPMENTS_NODE_NAME = /^(?:Inspect )?Seq Scan\b.*\bshipments\b/u;

const RUN_BUTTON_NAME_RE = /^Run/u;
const DEFAULT_SCHEMA_NAME = /^Default schema/u;
const WORKBENCH_STORAGE_KEY = "querylane.sql-workbench.v1";

const WORKBENCH_URL = `${DATABASE_URL}/workbench`;
const CHROMIUM_SESSION_STORAGE_BYTES = 5 * 1024 * 1024;

for (const { recovery, occupied, visits } of [
  {
    recovery: "refreshes once before offering manual recovery",
    occupied: 0,
    visits: [WORKBENCH_URL, WORKBENCH_URL],
  },
  {
    recovery: "offers manual recovery immediately when session storage is full",
    occupied: CHROMIUM_SESSION_STORAGE_BYTES - 1,
    visits: [WORKBENCH_URL],
  },
]) {
  test(`a missing editor chunk ${recovery}`, async ({ page }) => {
    await mockConsoleResources(page);

    await page.addInitScript((size) => {
      sessionStorage.setItem("x", "0".repeat(size));
    }, occupied);

    const editorChunk = "**/static/js/async/sql-editor.*.js";
    const navigations: string[] = [];

    page.on("request", (request) => {
      if (
        request.isNavigationRequest() &&
        request.frame() === page.mainFrame()
      ) {
        navigations.push(new URL(request.url()).pathname);
      }
    });

    await page.route(editorChunk, async (route) => {
      await route.abort();
    });

    await page.goto(WORKBENCH_URL, { waitUntil: "domcontentloaded" });

    await expect(
      page.getByText("Automatic refresh paused", { exact: false })
    ).toBeVisible();

    expect(navigations).toEqual(visits);

    await page.unroute(editorChunk);

    await page.getByRole("button", { name: "Refresh now" }).click();

    await expect(
      page.getByRole("textbox", { name: "SQL editor" })
    ).toBeVisible();

    expect(navigations).toEqual([...visits, WORKBENCH_URL]);
  });
}

test("invalid saved SQL work stays recoverable after creating a new draft", async ({
  page,
}) => {
  const raw = JSON.stringify({
    version: 0,
    state: { workspaces: "broken", history: {}, savedQueries: {} },
  });

  await mockConsoleResources(page);

  await page.addInitScript(
    ({ key, value }) => {
      if (localStorage.getItem(key) === null) {
        localStorage.setItem(key, value);
      }
    },
    { key: WORKBENCH_STORAGE_KEY, value: raw }
  );

  await page.goto(`${DATABASE_URL}/workbench`);

  await expect(
    page.getByText("Saved SQL work could not be loaded", { exact: true })
  ).toBeVisible();

  await page
    .getByRole("textbox", { name: "SQL editor" })
    .fill("SELECT 'new draft';");

  await page.reload();

  await expect(page.getByRole("textbox", { name: "SQL editor" })).toContainText(
    "SELECT 'new draft';"
  );

  const recovered = await page.evaluate(
    (key) => localStorage.getItem(key),
    `${WORKBENCH_STORAGE_KEY}.recovery`
  );

  expect(recovered).toBe(raw);
});

test("keeps saved SQL intact when Chromium cannot fit a recovery copy", async ({
  page,
}) => {
  const key = WORKBENCH_STORAGE_KEY;
  const recoveryKey = `${key}.recovery`;

  const raw = JSON.stringify({
    state: { workspaces: "broken".padEnd(3 * 1024 * 1024) },
    version: 0,
  });

  const pageErrors: string[] = [];

  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  await mockConsoleResources(page);

  await page.addInitScript(
    ({ storageKey, value }) => {
      localStorage.setItem(storageKey, value);
    },
    { storageKey: key, value: raw }
  );

  await page.goto(`${DATABASE_URL}/workbench`);

  await test.step("edit SQL after recovery runs out of storage", async () => {
    await page
      .getByRole("textbox", { name: "SQL editor" })
      .fill("SELECT 'keep this in memory';");

    await expect(
      page.getByText("SQL changes are only stored in memory", { exact: true })
    ).toBeVisible();
  });

  expect(pageErrors).toEqual([
    `Failed to execute 'setItem' on 'Storage': Setting the value of '${recoveryKey}' exceeded the quota.`,
  ]);

  const stored = await page.evaluate(
    ({ expected, original, recovery }) => ({
      originalIntact: localStorage.getItem(original) === expected,
      recovery: localStorage.getItem(recovery),
    }),
    { expected: raw, original: key, recovery: recoveryKey }
  );

  expect(stored).toEqual({ originalIntact: true, recovery: null });
});

test("workbench recovers from an error and inspects the live execution plan", async ({
  page,
  checkAccessibility,
}) => {
  await mockConsoleResources(page);

  await mockRpc(page, "SQLService/ValidateQuery", {});

  const rowLimits: number[] = [];

  await mockRpcStream(page, "SQLService/ExecuteQuery", {
    respond: async (request) => {
      const { rowLimit } = await readWorkbenchExecution(request);

      rowLimits.push(rowLimit);

      if (rowLimits.length === 1) {
        return connectStreamResponse(
          [],
          new ConnectError("query connection interrupted", Code.Aborted)
        );
      }

      return connectStreamResponse(workbenchQueryMessages({ truncated: true }));
    },
  });

  await mockRpc(page, "SQLService/ExplainQuery", {
    plan: EXPLAIN_ANALYZE_FIXTURE,
  });

  const url = `${DATABASE_URL}/workbench`;

  await page.goto(url);

  const limit = page.getByRole("combobox", { name: "Row limit", exact: true });

  await expect(limit).toContainText("1,000 rows");

  await limit.click();

  await page.getByRole("option", { name: "5,000 rows", exact: true }).click();

  await expect(limit).toContainText("5,000 rows");

  await expect(limit).toBeFocused();

  await page
    .getByRole("textbox", { name: "SQL editor" })
    .fill("SELECT * FROM shipping.shipments;");

  await page.getByRole("button", { name: RUN_BUTTON_NAME_RE }).click();

  await page.getByRole("button", { name: "Retry", exact: true }).click();

  await expect(page.getByText("ML-2026-048292", { exact: true })).toBeVisible();

  await expect(
    page.getByText("Stopped at the 5,000 row limit", { exact: true })
  ).toBeVisible();

  const firstRow = page.getByRole("grid").getByRole("row").nth(1);

  await expect(firstRow).toContainText("ML-2026-048292");

  await page
    .getByRole("button", { name: "Open options for column ref" })
    .click();

  await page.getByRole("menuitemcheckbox", { name: "Sort descending" }).click();

  await expect(firstRow).toContainText("ML-2026-048296");

  expect(rowLimits).toEqual([5000, 5000]);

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

  await expect(page).toHaveURL(({ pathname }) => pathname === url);

  await page.reload();

  await expect(page.getByRole("textbox", { name: "SQL editor" })).toContainText(
    "SELECT * FROM shipping.shipments;"
  );

  await expect(page.getByText("No results yet", { exact: true })).toBeVisible();

  expect(rowLimits).toEqual([5000, 5000]);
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

  await mockRpcResponse(
    page,
    "SchemaService/ListSchemas",
    ({ filter, pageSize }) => {
      if (pageSize === 50) {
        filters.push(typeof filter === "string" ? filter : "");

        if (filters.length === 2) {
          return Response.json(
            {
              code: "unavailable",
              message: "Schema search temporarily unavailable",
            },
            { status: 503 }
          );
        }
      }

      return Response.json({
        schemas: [
          {
            name: `${DATABASE_URL.slice(1)}/schemas/public`,
            displayName: "public",
            isSystemSchema: false,
          },
        ],
      });
    }
  );

  await page.goto(`${DATABASE_URL}/workbench`);

  const trigger = page.getByRole("button", { name: DEFAULT_SCHEMA_NAME });

  await trigger.click();

  const search = page.getByRole("combobox", { name: "Search schemas…" });
  const popup = page.getByRole("dialog").filter({ has: search });
  const option = popup.getByRole("option", { name: "public", exact: true });
  const status = popup.getByRole("status", { name: "Schema search status" });

  await expect(option).toBeVisible();

  await search.fill("public");

  await expect(status).toHaveText("Couldn't load schemas.");

  await popup.getByRole("button", { name: "Retry schema search" }).click();

  await expect(status).toHaveText("1 schema loaded.");

  await expect(status).toHaveAttribute("aria-live", "polite");

  await checkAccessibility();

  await option.click();

  await expect(popup).toBeHidden();

  await expect(trigger).toContainText("public");

  await expect(trigger).toBeFocused();

  expect(filters).toEqual(["", 'name:"public"', 'name:"public"']);
  expect(executions).toBe(0);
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
