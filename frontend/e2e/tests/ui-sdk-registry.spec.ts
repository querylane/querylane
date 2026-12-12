import type { Page } from "playwright/test";
import { isRecord, isUnknownArray } from "../../src/lib/value-guards";
import {
  busyActivity,
  queryInsights,
} from "../../src/test/fixtures/console-resource-fixtures";
import { accessMapFixture } from "../../src/test/fixtures/role-fixtures";
import {
  ACTIVITY_URL,
  CONFIGURATION_URL,
  DATABASE_URL,
  INSTANCE_URL,
  mockConsoleResources,
} from "../visual/console-resource-fixtures";
import { mockRolesScreen } from "../visual/role-fixtures";
import { expect, test } from "./base";
import { mockClipboard } from "./clipboard";
import { mockDataExplorerApp } from "./data-explorer-fixtures";
import { mockOverviewSupportData } from "./helpers";

test.use({ launchOptions: { args: ["--enable-features=WebMCP"] } });

async function expectTools(page: Page) {
  await expect
    .poll(async () => {
      const tools = await page.webmcp.tools();
      return tools.map((tool) => tool.name).toSorted();
    })
    .toEqual(["act", "query", "snapshot"]);
}

test("the Roles popover stays open for each separately approved native action", async ({
  page,
}) => {
  const reviews: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/agent-tools.review.")) {
      reviews.push(request.url());
    }
  });
  await mockRolesScreen(page, accessMapFixture());
  await page.goto("/instances/production/roles?tab=map");
  const trigger = page.getByRole("button", { name: "View", exact: true });
  await expect(trigger).toBeVisible();
  await expectTools(page);
  // A button rendered as a popup trigger has exactly one interaction owner.
  const controls: unknown = await page.webmcp.callTool("snapshot", {});
  const views = isUnknownArray(controls)
    ? controls.filter((entry) => isRecord(entry) && entry["label"] === "View")
    : [];
  expect(views).toEqual([expect.objectContaining({ component: "base-popup" })]);
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Access filters" });
  const grants = panel.getByRole("switch", {
    name: "Direct grants",
    exact: true,
  });
  const owned = panel.getByRole("switch", {
    name: "Owned objects",
    exact: true,
  });
  await expect(grants).toBeChecked();
  await grants.press("Space");
  await expect(grants).not.toBeChecked();
  await expect(owned).toBeChecked();
  const found: unknown = await page.webmcp.callTool("query", {
    text: "Direct grants",
  });
  expect(found).toEqual([
    expect.objectContaining({
      component: "switch",
      label: "Direct grants",
      actions: expect.arrayContaining(["setChecked"]),
    }),
  ]);
  const step = { ref: "Direct grants", action: "setChecked", args: [true] };
  const batch = page.webmcp.callTool("act", {
    steps: [
      step,
      { ref: "Owned objects", action: "setChecked", args: [false] },
    ],
  });
  const approval = page.getByRole("dialog", {
    name: "Approve one agent action?",
  });
  const approve = approval.getByRole("button", { name: "Approve action" });
  const deny = approval.getByRole("button", { name: "Deny action" });
  await expect(deny).toBeFocused();
  await expect(approval).toContainText("Turn Direct grants on");
  await approve.click();
  await expect(approval).toContainText("Turn Owned objects off");
  await expect(deny).toBeFocused();
  await deny.click();
  await expect(batch).resolves.toMatchObject({
    ok: false,
    error: { step: 1 },
  });
  await expect(grants).toBeChecked();
  await expect(owned).toBeChecked();
  const retry = page.webmcp.callTool("act", {
    steps: [{ ref: "Owned objects", action: "setChecked", args: [false] }],
  });
  await expect(approval).toContainText("Turn Owned objects off");
  await approve.click();
  await expect(retry).resolves.toMatchObject({ ok: true });
  await expect(owned).not.toBeChecked();
  await owned.press("Escape");
  await expect(panel).toBeHidden();
  await expect(
    page.getByRole("button", { name: "View, 1 filter hidden", exact: true })
  ).toBeFocused();
  expect(reviews).toEqual([]);
});

const REPLICATION_ROW = /Replication/u;

test("health disclosure links to a live panel only while expanded", async ({
  page,
}) => {
  await mockConsoleResources(page);
  await page.goto(INSTANCE_URL);
  const health = page.getByRole("region", { name: "Health checks" });
  const trigger = health.getByRole("button", { name: REPLICATION_ROW });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).not.toHaveAttribute("aria-controls");
  await trigger.press("Space");
  const detail = health.getByText("Streaming replicas");
  await expect(detail).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  expect(
    await trigger.evaluate(
      (button) => button.ariaControlsElements?.[0]?.textContent
    )
  ).toContain("Streaming replicas");
  await trigger.press("Enter");
  await expect(detail).toBeHidden();
  await expect(trigger).not.toHaveAttribute("aria-controls");
  await expect(trigger).toBeFocused();
});

const SQL = "SELECT * FROM events WHERE account_id = $1";

async function expectNoQueryText(page: Page) {
  const snapshot: unknown = await page.webmcp.callTool("snapshot", {});
  expect(JSON.stringify(snapshot)).not.toContain("account_id");
  expect(JSON.stringify(snapshot)).not.toContain("processed_at");
  const matches: unknown = await page.webmcp.callTool("query", {
    text: "account_id",
  });
  expect(matches).toEqual([]);
}

test("people can inspect SQL while it stays out of WebMCP", async ({
  page,
}) => {
  await mockConsoleResources(page, { queryInsights: queryInsights() });
  await page.goto(DATABASE_URL);
  await expect(page.getByText(SQL, { exact: true })).toBeVisible();
  await expectTools(page);
  await expectNoQueryText(page);
  await page.getByRole("button", { exact: true, name: "Insights" }).click();
  const drawer = page.getByRole("dialog", { name: "Query insights" });
  await expect(
    drawer.getByRole("progressbar", {
      name: `Runtime relative to top query for ${SQL}`,
    })
  ).toBeVisible();
  await expectNoQueryText(page);
  const filter = drawer.getByRole("textbox", { name: "Search queries…" });
  await filter.fill("account_id");
  await expect(filter).toHaveValue("account_id");
  await expectNoQueryText(page);
  await drawer.getByRole("button", { name: SQL, exact: true }).click();
  await expect(
    drawer.getByRole("button", { name: SQL, pressed: true })
  ).toBeVisible();
  await expectNoQueryText(page);
});

const ACTIVITY_ROW = /4302.*api-gateway.*UPDATE shipping\.shipments/u;

test("activity search and copying session SQL stay human-only", async ({
  page,
}) => {
  const readClipboard = await mockClipboard(page);
  await mockConsoleResources(page, { activity: busyActivity });
  await page.goto(ACTIVITY_URL);
  const filter = page.getByRole("textbox", {
    name: "Search query, user, app…",
  });
  await filter.fill("shipping.shipments");
  await expect(filter).toHaveValue("shipping.shipments");
  await expectTools(page);
  const snapshot: unknown = await page.webmcp.callTool("snapshot", {});
  expect(JSON.stringify(snapshot)).not.toContain("shipping.shipments");
  const session = page.getByRole("button", { name: ACTIVITY_ROW }).first();
  await session.click();
  const inspector = page.getByRole("dialog", { name: "Session 4302" });
  const copyButton = inspector.getByRole("button", { name: "Copy SQL" });
  await expect(copyButton).toBeVisible();
  const detail: unknown = await page.webmcp.callTool("snapshot", {});
  expect(JSON.stringify(detail)).not.toContain("shipping.shipments");
  expect(JSON.stringify(detail)).not.toContain("Copy SQL");
  const copy: unknown = await page.webmcp.callTool("query", {
    text: "Copy SQL",
  });
  expect(copy).toEqual([]);
  await copyButton.click();
  await expect.poll(readClipboard).toContain("shipping.shipments");
});

test("only people can copy trigger and index SQL", async ({ page }) => {
  const readClipboard = await mockClipboard(page);
  await mockOverviewSupportData(page);
  await mockDataExplorerApp(page);
  await page.goto(
    "/instances/production/databases/appdb/explorer?schema=public&category=tables&name=orders&tab=triggers"
  );
  const trigger = "Copy SQL for orders_audit_trigger";
  const button = page.getByRole("button", { name: trigger });
  await expect(button).toBeVisible();
  await expectTools(page);
  const triggers: unknown = await page.webmcp.callTool("snapshot", {});
  expect(JSON.stringify(triggers)).not.toContain(trigger);
  await button.click();
  await expect.poll(readClipboard).toContain("orders_audit_trigger");

  await page.getByRole("tab", { name: "Indexes" }).click();
  const index = "Copy CREATE INDEX SQL";
  const first = page.getByRole("button", { name: index }).first();
  await expect(first).toBeVisible();
  const indexes: unknown = await page.webmcp.callTool("snapshot", {});
  expect(JSON.stringify(indexes)).not.toContain(index);
  await first.click();
  await expect.poll(readClipboard).toContain("INDEX");
});

test("without WebMCP, editing a connection does not download agent tools", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, "modelContext", { value: undefined });
  });
  await mockConsoleResources(page);
  const tools: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/agent-tools.")) {
      tools.push(request.url());
    }
  });
  await page.goto(CONFIGURATION_URL);
  const name = page.getByRole("textbox", { name: "Display name", exact: true });
  await name.fill("Human draft");
  await expect(name).toHaveValue("Human draft");
  await expect(
    page.getByRole("button", { name: "Save changes" })
  ).toBeEnabled();
  expect(tools).toEqual([]);
});

test("approving a menu checkbox preserves the multi-select filter", async ({
  page,
}) => {
  await mockRolesScreen(page, accessMapFixture());
  await page.goto("/instances/production/roles?tab=map");
  await page.getByRole("button", { name: "Type", exact: true }).click();
  const users = page.getByRole("menuitemcheckbox", { name: "Users 5" });
  await expect(users).not.toBeChecked();
  await expectTools(page);
  const change = page.webmcp.callTool("act", {
    steps: [{ ref: "Users 5", action: "setChecked", args: [true] }],
  });
  const approval = page.getByRole("dialog", {
    name: "Approve one agent action?",
  });
  await expect(approval).toContainText("Check Users 5");
  await approval.getByRole("button", { name: "Approve action" }).click();
  await expect(change).resolves.toMatchObject({ ok: true });
  await expect(users).toBeChecked();
  await users.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
});
