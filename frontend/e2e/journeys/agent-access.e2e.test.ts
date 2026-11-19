import type { Page } from "playwright/test";
import {
  CONFIGURATION_URL,
  mockConsoleResources,
} from "../visual/console-resource.fixture";
import { expect, test } from "./browser.test-utils";

const AGENT_ACCESS_BUTTON = /agent access/iu;

test.use({ launchOptions: { args: ["--enable-features=WebMCP"] } });

async function registeredToolNames(page: Page) {
  const tools = await page.webmcp.tools();
  return tools.map((tool) => tool.name).toSorted();
}

interface AgentStep {
  action: string;
  args?: unknown[];
  ref: string;
}

function askAgent(page: Page, steps: AgentStep[]) {
  const pending: Promise<unknown> = page.webmcp.callTool("act", { steps });
  return pending;
}

test("agent access requires a person and never submits connection changes", async ({
  page,
}, testInfo) => {
  await mockConsoleResources(page);
  let updates = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/UpdateInstance")) {
      updates += 1;
    }
  });
  await page.goto(CONFIGURATION_URL);
  const name = page.getByRole("textbox", { name: "Display name", exact: true });
  await expect(name).toBeVisible();
  const original = await name.inputValue();
  await expect
    .poll(() => registeredToolNames(page))
    .toEqual(["act", "query", "snapshot"]);
  await expect(
    page.getByRole("button", { name: AGENT_ACCESS_BUTTON })
  ).toHaveCount(0);

  const tools = await page.webmcp.tools();
  expect(
    tools.map(({ name: toolName, annotations }) => ({
      name: toolName,
      annotations: {
        consequential: annotations?.consequential ?? false,
        readOnly: annotations?.readOnly ?? false,
        untrustedContent: annotations?.untrustedContent ?? false,
      },
    }))
  ).toEqual(
    expect.arrayContaining([
      {
        name: "snapshot",
        annotations: {
          consequential: false,
          readOnly: true,
          untrustedContent: true,
        },
      },
      {
        name: "query",
        annotations: {
          consequential: false,
          readOnly: true,
          untrustedContent: true,
        },
      },
      {
        name: "act",
        annotations: {
          consequential: true,
          readOnly: false,
          untrustedContent: true,
        },
      },
    ])
  );
  const query: unknown = await page.webmcp.callTool("query", {
    text: "Display name",
  });
  expect(JSON.stringify(query)).toContain("Display name");
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("agent-audit-secret");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
  const snapshot: unknown = await page.webmcp.callTool("snapshot", {});
  expect(JSON.stringify(snapshot)).toContain("[redacted]");
  expect(JSON.stringify(snapshot)).not.toContain("agent-audit-secret");
  const secretQuery: unknown = await page.webmcp.callTool("query", {
    text: "Password",
  });
  expect(JSON.stringify(secretQuery)).toContain("[redacted]");
  expect(JSON.stringify(secretQuery)).not.toContain("agent-audit-secret");

  const step = {
    ref: "Display name",
    action: "setValue",
    args: ["Agent preview (not saved)"],
  };
  const denied = askAgent(page, [step]);
  const approval = page.getByRole("dialog", {
    name: "Approve one agent action?",
  });
  await expect(approval).toBeVisible();
  await expect(
    page.locator('input[data-instance-config-field="displayName"]')
  ).toHaveValue(original);
  const screenshot = testInfo.outputPath("agent-approval.png");
  await page.screenshot({ path: screenshot });
  await testInfo.attach("Agent approval on the configuration page", {
    path: screenshot,
    contentType: "image/png",
  });
  const visible: unknown = await page.webmcp.callTool("snapshot", {});
  expect(JSON.stringify(visible)).not.toContain("Approve action");
  await page.getByRole("button", { name: "Deny action" }).click();
  await expect(denied).resolves.toMatchObject({ ok: false });
  await expect(approval).toBeHidden();
  await expect(name).toHaveValue(original);

  const approved = askAgent(page, [step]);
  await expect(approval).toBeVisible();
  await page
    .getByRole("button", { name: "Approve action" })
    .evaluate((button) =>
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    );
  await expect(approval).toBeVisible();
  await expect(
    page.locator('input[data-instance-config-field="displayName"]')
  ).toHaveValue(original);
  await page.getByRole("button", { name: "Approve action" }).click();
  const outcome = await approved;
  expect(outcome).toMatchObject({ ok: true });
  expect(JSON.stringify(outcome)).not.toContain("agent-audit-secret");
  await expect(approval).toBeHidden();
  await expect(name).toHaveValue("Agent preview (not saved)");
  await expect(
    askAgent(page, [{ ref: "Save changes", action: "press" }])
  ).resolves.toMatchObject({ ok: false });
  expect(updates).toBe(0);

  const batch = askAgent(page, [
    { ...step, args: ["Approved batch step"] },
    { ...step, args: ["Unapproved batch step"] },
  ]);
  await expect(approval).toBeVisible();
  await page.getByRole("button", { name: "Approve action" }).click();
  await expect(
    page.locator('input[data-instance-config-field="displayName"]')
  ).toHaveValue("Approved batch step");
  await expect(approval).toBeVisible();
  await page.getByRole("button", { name: "Deny action" }).click();
  await expect(batch).resolves.toMatchObject({ ok: false });
  await expect(name).toHaveValue("Approved batch step");
  expect(updates).toBe(0);
  await page.reload();
  await expect(name).toHaveValue(original);
  await expect
    .poll(() => registeredToolNames(page))
    .toEqual(["act", "query", "snapshot"]);
  await expect(
    page.getByRole("button", { name: AGENT_ACCESS_BUTTON })
  ).toHaveCount(0);
  expect(updates).toBe(0);
});
