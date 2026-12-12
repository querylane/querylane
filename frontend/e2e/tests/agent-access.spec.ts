import type { Page } from "playwright/test";
import {
  CONFIGURATION_URL,
  mockConsoleResources,
} from "../visual/console-resource-fixtures";
import { expect, test } from "./base";

// Agent access has no user-facing switch; any such button would be a regression.
const AGENT_ACCESS_BUTTON = /agent access/iu;

interface BrowserAgentTool {
  annotations: {
    consequentialHint: boolean;
    readOnlyHint: boolean;
    untrustedContentHint: boolean;
  };
  execute: (input: unknown) => unknown;
  name: string;
}

declare global {
  interface Document {
    querylaneAgentTestTools?: Map<string, BrowserAgentTool>;
  }
}

interface AgentStep {
  action: string;
  args?: unknown[];
  ref: string;
}

function askAgent(page: Page, steps: AgentStep[]) {
  return page.evaluate((requestedSteps) => {
    const tool = document.querylaneAgentTestTools?.get("act");
    if (!tool) {
      throw new Error("Expected the registered WebMCP act tool");
    }
    return tool.execute({ steps: requestedSteps });
  }, steps);
}

test("native tools run allowed steps immediately and stop before a manual save", async ({
  page,
}) => {
  // Stub only the experimental browser API, not the SDK, app, or form state.
  await page.addInitScript(() => {
    const tools = new Map<string, BrowserAgentTool>();
    Object.defineProperty(document, "querylaneAgentTestTools", {
      value: tools,
    });
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: {
        registerTool(
          tool: BrowserAgentTool,
          { signal }: { signal: AbortSignal }
        ) {
          tools.set(tool.name, tool);
          signal.addEventListener(
            "abort",
            () => {
              tools.delete(tool.name);
            },
            { once: true }
          );
          return Promise.resolve();
        },
      },
    });
  });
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
  // Tools register on load; there is no header switch an agent could press.
  await expect
    .poll(() => page.evaluate(() => document.querylaneAgentTestTools?.size))
    .toBe(3);
  await expect(
    page.getByRole("button", { name: AGENT_ACCESS_BUTTON })
  ).toHaveCount(0);

  expect(
    await page.evaluate(() =>
      [...(document.querylaneAgentTestTools?.keys() ?? [])].toSorted()
    )
  ).toEqual(["act", "query", "snapshot"]);
  expect(
    await page.evaluate(() =>
      [...(document.querylaneAgentTestTools?.values() ?? [])].map(
        ({ name: toolName, annotations }) => ({ name: toolName, annotations })
      )
    )
  ).toEqual(
    expect.arrayContaining([
      {
        name: "snapshot",
        annotations: {
          consequentialHint: false,
          readOnlyHint: true,
          untrustedContentHint: true,
        },
      },
      {
        name: "query",
        annotations: {
          consequentialHint: false,
          // SDK query can open a closed control to find a match.
          readOnlyHint: false,
          untrustedContentHint: true,
        },
      },
      {
        name: "act",
        annotations: {
          consequentialHint: true,
          readOnlyHint: false,
          untrustedContentHint: true,
        },
      },
    ])
  );
  const query = await page.evaluate(() =>
    document.querylaneAgentTestTools
      ?.get("query")
      ?.execute({ text: "Display name" })
  );
  expect(JSON.stringify(query)).toContain("Display name");
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("agent-audit-secret");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
  const snapshot = await page.evaluate(() =>
    document.querylaneAgentTestTools?.get("snapshot")?.execute({})
  );
  expect(JSON.stringify(snapshot)).toContain("[redacted]");
  expect(JSON.stringify(snapshot)).not.toContain("agent-audit-secret");
  const secretQuery = await page.evaluate(() =>
    document.querylaneAgentTestTools
      ?.get("query")
      ?.execute({ text: "Password" })
  );
  expect(JSON.stringify(secretQuery)).toContain("[redacted]");
  expect(JSON.stringify(secretQuery)).not.toContain("agent-audit-secret");

  const step = {
    ref: "Display name",
    action: "setValue",
    args: ["Agent preview (not saved)"],
  };
  const outcome = await askAgent(page, [step]);
  expect(outcome).toMatchObject({ ok: true });
  expect(JSON.stringify(outcome)).not.toContain("agent-audit-secret");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(name).toHaveValue("Agent preview (not saved)");

  // The first change takes effect; the protected step ends the batch immediately.
  const batch = await askAgent(page, [
    { ...step, args: ["Automatic draft edit"] },
    { ref: "Save changes", action: "press" },
    { ...step, args: ["Must not run"] },
  ]);
  expect(batch).toMatchObject({ ok: false, error: { step: 1 } });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(name).toHaveValue("Automatic draft edit");
  expect(updates).toBe(0);
  await page.reload();
  await expect(name).toHaveValue(original);
  await expect
    .poll(() => page.evaluate(() => document.querylaneAgentTestTools?.size))
    .toBe(3);
  await expect(
    page.getByRole("button", { name: AGENT_ACCESS_BUTTON })
  ).toHaveCount(0);
  expect(updates).toBe(0);
});
