import type { Page } from "playwright/test";
import {
  CONFIGURATION_URL,
  mockConsoleResources,
} from "../../visual/console/console-resource.fixture";
import { expect, test } from "../browser.test-utils";
import { askAgent } from "./agent-action.test-utils";

const AGENT_ACCESS_BUTTON = /agent access/iu;

test.use({ launchOptions: { args: ["--enable-features=WebMCP"] } });

const registeredToolNames = async (page: Page) => {
  const tools = await page.webmcp.tools();

  return tools.map((tool) => tool.name).toSorted();
};

test("agent access requires a person and never submits connection changes", async ({
  page,
}) => {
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
    .poll(async () => await registeredToolNames(page))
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

  const approval = page.getByRole("dialog", {
    name: "Approve one agent action?",
  });

  const pendingName = page.locator(
    'input[data-instance-config-field="displayName"]'
  );

  const approve = approval.getByRole("button", { name: "Approve action" });
  const deny = approval.getByRole("button", { name: "Deny action" });

  const denied = await askAgent(page, [step], async () => {
    await expect(approval).toBeVisible();

    const observation: Promise<unknown> = page.webmcp.callTool("snapshot", {});

    const [visible] = await Promise.all([
      observation,
      expect(pendingName).toHaveValue(original),
    ]);

    expect(JSON.stringify(visible)).not.toContain("Approve action");

    await deny.click();
  });

  expect(denied).toMatchObject({ ok: false });

  await expect(approval).toBeHidden();

  await expect(name).toHaveValue(original);

  await expect(
    page.getByRole("region", { name: "Agent draft review" })
  ).toBeHidden();

  const outcome = await askAgent(page, [step], async () => {
    await approve.dispatchEvent("click");

    await expect(pendingName).toHaveValue(original);

    await approve.click();
  });

  expect(outcome).toMatchObject({ ok: true });
  expect(JSON.stringify(outcome)).not.toContain("agent-audit-secret");

  await expect(approval).toBeHidden();

  await expect(name).toHaveValue("Agent preview (not saved)");

  await expect(
    page.webmcp.callTool("act", {
      steps: [{ ref: "Save changes", action: "press" }],
    })
  ).resolves.toMatchObject({ ok: false });

  expect(updates).toBe(0);

  const sslMode = page.getByRole("combobox", { name: "SSL mode" });

  await expect(sslMode).toContainText("prefer");

  const batch = await askAgent(
    page,
    [
      { ...step, args: ["Approved batch step"] },
      { ref: "SSL mode", action: "setValue", args: ["verify-full"] },
    ],
    async () => {
      await approval
        .filter({ hasText: "Display name" })
        .getByRole("button", { name: "Approve action" })
        .click();

      await approval
        .filter({ hasText: "SSL mode" })
        .getByRole("button", { name: "Deny action" })
        .click();
    }
  );

  expect(batch).toMatchObject({ ok: false });

  await expect(name).toHaveValue("Approved batch step");

  await expect(sslMode).toContainText("prefer");

  expect(updates).toBe(0);

  await page.reload();

  await expect(name).toHaveValue(original);

  await expect
    .poll(async () => await registeredToolNames(page))
    .toEqual(["act", "query", "snapshot"]);

  await expect(
    page.getByRole("button", { name: AGENT_ACCESS_BUTTON })
  ).toHaveCount(0);

  expect(updates).toBe(0);
});
