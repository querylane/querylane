import type { Page } from "playwright/test";
import {
  CONFIGURATION_URL,
  INSTANCE_URL,
  mockConsoleResources,
} from "../visual/console-resource-fixtures";
import { expect, test } from "./base";
import {
  mockOverviewSupportData,
  mockReadyAppWithInstance,
  mockRpc,
  sampleInstance,
} from "./helpers";

// Agent access has no user-facing switch; any such button would be a regression.
const AGENT_ACCESS_BUTTON = /agent access/iu;

test.use({ launchOptions: { args: ["--enable-features=WebMCP"] } });

// The first generic adapter edit reveals the draft review without interrupting the user.
async function agentRename(page: Page, value: string) {
  const result = page.webmcp.callTool("act", {
    steps: [{ ref: "Display name", action: "setValue", args: [value] }],
  });
  await expect(result).resolves.toMatchObject({ ok: true });
  await expect(draftReview(page)).toBeVisible();
}
function draftReview(page: Page) {
  return page.getByRole("region", { name: "Agent draft review" });
}
async function agentEdit(page: Page, action: string, value: unknown) {
  const result = page.webmcp.callTool("act", {
    steps: [{ ref: "Instance draft", action, args: [value] }],
  });
  await expect(result).resolves.toMatchObject({ ok: true });
}

async function holdDraftHistory(page: Page) {
  const history = Promise.withResolvers<void>();
  await page.route("**/agent-tools.review.*.js", async (route) => {
    await history.promise;
    await route.continue();
  });
  return history.resolve;
}

async function expectLoadingDraft(page: Page) {
  await expect(page.getByText("Loading draft review…")).toBeVisible();
  await expect
    .poll(async () => {
      const tools = await page.webmcp.tools();
      return tools.length;
    })
    .toBe(3);
}

test("the first automatic edit is undoable even when draft history loads late", async ({
  page,
}) => {
  await mockConsoleResources(page);
  const release = await holdDraftHistory(page);
  const name = page.getByRole("textbox", { name: "Display name", exact: true });
  try {
    await page.goto(CONFIGURATION_URL, { waitUntil: "domcontentloaded" });
    await expectLoadingDraft(page);
    await name.fill("Unsaved human edit");
    const edit = page.webmcp.callTool("act", {
      steps: [
        { ref: "Display name", action: "setValue", args: ["First agent edit"] },
      ],
    });
    await expect(name).toHaveValue("Unsaved human edit");
    release();
    await expect(edit).resolves.toMatchObject({ ok: true });
    await expect(name).toHaveValue("First agent edit");
    await draftReview(page)
      .getByRole("button", { name: "Undo agent edits" })
      .click();
    await expect(name).toHaveValue("Unsaved human edit");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } finally {
    release();
  }
});

test("leaving a loading draft cancels the edit before it can reach another form", async ({
  page,
}) => {
  await mockConsoleResources(page);
  const release = await holdDraftHistory(page);
  const configuration = page.getByRole("link", {
    name: "Configuration",
    exact: true,
  });
  const name = page.getByRole("textbox", { name: "Display name", exact: true });
  try {
    await page.goto(INSTANCE_URL);
    await configuration.click();
    await expectLoadingDraft(page);
    const original = await name.inputValue();
    const edit = page.webmcp.callTool("act", {
      steps: [
        { ref: "Display name", action: "setValue", args: ["Abandoned edit"] },
      ],
    });
    await expect(name).toHaveValue(original);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${INSTANCE_URL}$`, "u"));
    await expect(edit).resolves.toMatchObject({ ok: false });
    release();
    await configuration.click();
    await expect(name).toHaveValue(original);
    await expect(draftReview(page)).toBeHidden();
  } finally {
    release();
  }
});

test("native WebMCP discovers the custom draft primitive and preserves human edits on undo", async ({
  page,
}) => {
  await mockConsoleResources(page);
  let writes = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/UpdateInstance")) {
      writes += 1;
    }
  });
  const agentChunks: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/agent-tools.")) {
      agentChunks.push(request.url());
    }
  });
  await page.goto(CONFIGURATION_URL);
  await expect(
    page.getByRole("textbox", { name: "Display name", exact: true })
  ).toBeVisible();
  // Tools register on load with no opt-in; the header has no agent switch.
  await expect(
    page.getByRole("button", { name: AGENT_ACCESS_BUTTON })
  ).toHaveCount(0);
  await expect(draftReview(page)).toBeHidden();
  await expect
    .poll(async () => {
      const tools = await page.webmcp.tools();
      return tools.map((tool) => tool.name).toSorted();
    })
    .toEqual(["act", "query", "snapshot"]);
  expect(agentChunks.length).toBeGreaterThan(0);
  const name = page.getByRole("textbox", { name: "Display name", exact: true });
  await expect(draftReview(page)).toBeHidden();
  // Hidden from people, but agents must still discover the draft primitive.
  await expect
    .poll(async () => {
      const beforeEdit: unknown = await page.webmcp.callTool("snapshot", {});
      return JSON.stringify(beforeEdit);
    })
    .toContain("instance-draft");
  expect(agentChunks.some((url) => url.includes("/agent-tools.review."))).toBe(
    true
  );
  await agentRename(page, "Agent draft name");
  await expect(name).toHaveValue("Agent draft name");
  const snapshot: unknown = await page.webmcp.callTool("snapshot", {});
  expect(JSON.stringify(snapshot)).toContain("instance-draft");
  expect(snapshot).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        component: "instance-draft",
        actions: [
          "setDisplayName",
          "setLabels",
          "setSslMode",
          "setSslNegotiation",
        ],
      }),
    ])
  );
  await name.fill("Human draft name");
  await agentEdit(page, "setSslMode", "verify-full");
  await page
    .getByRole("button", { name: "Undo agent edits", exact: true })
    .click();
  await expect(name).toHaveValue("Human draft name");
  await expect(
    page.getByText(
      "Agent draft edits undone; later human edits are preserved. Nothing was saved.",
      { exact: true }
    )
  ).toBeVisible();
  const invalidEdit = page.webmcp.callTool("act", {
    steps: [{ ref: "Instance draft", action: "setDisplayName", args: [""] }],
  });
  await expect(invalidEdit).resolves.toMatchObject({ ok: false });
  await expect(name).toHaveValue("Human draft name");
  await expect(
    page.getByRole("alert").filter({
      hasText:
        "The agent request was refused: The instance display name cannot be empty.",
    })
  ).toBeVisible();
  await expect(
    page.webmcp.callTool("act", {
      steps: [{ ref: "Save changes", action: "press" }],
    })
  ).resolves.toMatchObject({ ok: false });
  expect(writes).toBe(0);
  // Reloading forgets the unsaved draft history and registers tools again.
  await page.reload();
  await expect(name).toBeVisible();
  await expect
    .poll(async () => {
      const tools = await page.webmcp.tools();
      return tools.map((tool) => tool.name).toSorted();
    })
    .toEqual(["act", "query", "snapshot"]);
  await expect(draftReview(page)).toBeHidden();
});

test.describe("animated draft review", () => {
  test.use({
    reducedMotion: "no-preference",
    colorScheme: "dark",
    viewport: { width: 1280, height: 900 },
  });

  test("draft previews can be kept, reverted, and sought without overwriting a later edit", async ({
    page,
  }, testInfo) => {
    await mockConsoleResources(page);
    let writes = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/UpdateInstance")) {
        writes += 1;
      }
    });
    await page.goto(CONFIGURATION_URL);
    const name = page.getByRole("textbox", {
      name: "Display name",
      exact: true,
    });
    await expect(name).toBeVisible();
    const original = await name.inputValue();
    const review = draftReview(page);
    await expect(review).toBeHidden();
    await page.webmcp.callTool("snapshot", {});
    await page.webmcp.callTool("query", { text: "Display name" });
    await expect(
      page.webmcp.callTool("act", {
        steps: [{ ref: "Save changes", action: "press" }],
      })
    ).resolves.toMatchObject({ ok: false });
    await expect(name).toHaveValue(original);
    await expect(review).toBeHidden();
    await agentRename(page, "Operations — Déjà vu 🌊 / 本番 / فريق");
    await name.fill("Human checkpoint");
    await page.getByRole("radio", { name: "Start", exact: true }).click();
    await expect(
      page.getByRole("radio", { name: "Start", exact: true })
    ).toHaveAttribute("aria-checked", "true");
    await page
      .getByRole("button", { name: "Preview revision", exact: true })
      .click();
    await expect(name).toHaveValue(original);
    await expect(
      page.getByRole("button", { name: "Revert preview", exact: true })
    ).toBeEnabled();
    await page
      .getByRole("button", { name: "Revert preview", exact: true })
      .click();
    await expect(name).toHaveValue("Human checkpoint");
    await expect(
      page.getByText("Preview reverted. Nothing was saved.", { exact: true })
    ).toBeVisible();

    await page.getByRole("radio", { name: "Start", exact: true }).click();
    await expect(
      page.getByRole("radio", { name: "Start", exact: true })
    ).toHaveAttribute("aria-checked", "true");
    await page
      .getByRole("button", { name: "Preview revision", exact: true })
      .click();
    await expect(name).toHaveValue(original);
    await page
      .getByRole("button", { name: "Keep current draft", exact: true })
      .click();
    await expect(
      page.getByText("Current draft kept. Saving remains manual.", {
        exact: true,
      })
    ).toBeVisible();
    await page.getByRole("radio", { name: "Start", exact: true }).click();
    await expect(
      page.getByRole("radio", { name: "Start", exact: true })
    ).toHaveAttribute("aria-checked", "true");
    await page
      .getByRole("button", { name: "Restore revision", exact: true })
      .click();
    await expect(
      page.getByText("Draft revision restored. Nothing was saved.", {
        exact: true,
      })
    ).toBeVisible();

    // Restoring Start drops the agent revision once the draft changes again,
    // so a fresh agent edit is what keeps the review on screen.
    await agentRename(page, "Agent checkpoint");
    await page.getByRole("radio", { name: "Start", exact: true }).click();
    await expect(
      page.getByRole("radio", { name: "Start", exact: true })
    ).toHaveAttribute("aria-checked", "true");
    await page
      .getByRole("button", { name: "Preview revision", exact: true })
      .click();
    await expect(name).toHaveValue(original);
    await name.fill("Later human edit");
    await page
      .getByRole("button", { name: "Revert preview", exact: true })
      .click();
    await expect(
      page.getByText(
        "Some preview fields could not be reverted. Later edits, protected values, and refused changes were kept. Review the current draft.",
        { exact: true }
      )
    ).toBeVisible();
    await expect(name).toHaveValue("Later human edit");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const image = testInfo.outputPath("agent-draft-review.png");
    await review.screenshot({ path: image });
    await testInfo.attach("Native WebMCP draft review", {
      path: image,
      contentType: "image/png",
    });
    expect(writes).toBe(0);
  });
});

test("native observation and history exclude credentials and clear on reload", async ({
  page,
}) => {
  await mockConsoleResources(page);
  await page.goto(CONFIGURATION_URL);
  const review = draftReview(page);
  await expect(
    page.getByRole("textbox", { name: "Display name", exact: true })
  ).toBeVisible();
  await expect(review).toBeHidden();
  await page
    .getByLabel("Password", { exact: true })
    .fill("native-history-secret");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "type",
    "text"
  );
  const snapshot: unknown = await page.webmcp.callTool("snapshot", {});
  const queried: unknown = await page.webmcp.callTool("query", {
    text: "Password",
  });
  expect(JSON.stringify(snapshot)).not.toContain("native-history-secret");
  expect(JSON.stringify(queried)).toContain("[redacted]");
  expect(JSON.stringify(queried)).not.toContain("native-history-secret");
  await agentRename(page, "Unsaved private-tab draft");
  await expect(review.getByRole("radio")).toHaveCount(2);
  await expect(review).not.toContainText("native-history-secret");
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "Display name", exact: true })
  ).not.toHaveValue("Unsaved private-tab draft");
  await expect
    .poll(async () => {
      const tools = await page.webmcp.tools();
      return tools.length;
    })
    .toBe(3);
  await expect(review).toBeHidden();
});

test("manual saves reset draft history and the review fits on a phone", async ({
  page,
  checkAccessibility,
}, testInfo) => {
  await mockOverviewSupportData(page);
  await mockReadyAppWithInstance(page);
  await mockRpc(page, "InstanceService/UpdateInstance", {
    instance: sampleInstance,
  });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(CONFIGURATION_URL);
  const review = draftReview(page);
  await expect(
    page.getByRole("textbox", { name: "Display name", exact: true })
  ).toBeVisible();
  await expect(review).toBeHidden();
  await agentRename(page, "Manually saved draft");
  await expect(review.getByRole("radio")).toHaveCount(2);
  const before = await review.boundingBox();
  expect(before).not.toBeNull();
  expect(before?.x).toBeGreaterThanOrEqual(0);
  expect((before?.x ?? 0) + (before?.width ?? 0)).toBeLessThanOrEqual(320);
  await checkAccessibility();
  await testInfo.attach("Draft review on a phone", {
    body: await review.screenshot(),
    contentType: "image/png",
  });
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByText("Instance configuration saved.", { exact: true })
  ).toBeVisible();
  // Saving resets history to its baseline, so no agent edit remains to review.
  await expect(review).toBeHidden();
  await checkAccessibility();
});

test("a canceled preview revert reports refusal instead of claiming success", async ({
  page,
}) => {
  await mockConsoleResources(page);
  await page.goto(CONFIGURATION_URL);
  const name = page.getByRole("textbox", { name: "Display name", exact: true });
  await expect(name).toBeVisible();
  const original = await name.inputValue();
  await expect(draftReview(page)).toBeHidden();
  await agentRename(page, "Agent proposal");
  await name.fill("");
  await page.getByRole("radio", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("radio", { name: "Start", exact: true })
  ).toHaveAttribute("aria-checked", "true");
  await page
    .getByRole("button", { name: "Preview revision", exact: true })
    .click();
  await expect(name).toHaveValue(original);
  await page
    .getByRole("button", { name: "Revert preview", exact: true })
    .click();
  await expect(name).toHaveValue(original);
  await expect(
    page.getByText(
      "Some preview fields could not be reverted. Later edits, protected values, and refused changes were kept. Review the current draft.",
      { exact: true }
    )
  ).toBeVisible();
});

test("leaving the form during a preview forgets the prior draft session", async ({
  page,
}) => {
  await mockConsoleResources(page);
  await page.goto(INSTANCE_URL);
  await page.getByRole("link", { name: "Configuration", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${CONFIGURATION_URL}$`, "u"));
  const name = page.getByRole("textbox", { name: "Display name", exact: true });
  await expect(name).toBeVisible();
  const original = await name.inputValue();
  await expect(draftReview(page)).toBeHidden();
  await agentRename(page, "Unsaved previous form");
  await page.getByRole("radio", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("radio", { name: "Start", exact: true })
  ).toHaveAttribute("aria-checked", "true");
  await page
    .getByRole("button", { name: "Preview revision", exact: true })
    .click();
  await expect(name).toHaveValue(original);
  await expect(
    page.getByRole("button", { name: "Revert preview", exact: true })
  ).toBeEnabled();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${INSTANCE_URL}$`, "u"));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("link", { name: "Configuration", exact: true }).click();
  await expect(name).toHaveValue(original);
  // The fresh form starts with no agent history, so the review stays hidden.
  await expect(draftReview(page)).toBeHidden();
});

test("native WebMCP discovers and edits Base UI controls through adapters without permitting saves", async ({
  page,
}) => {
  await mockConsoleResources(page);
  let writes = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/UpdateInstance")) {
      writes += 1;
    }
  });
  await page.goto(CONFIGURATION_URL);
  await expect(
    page.getByRole("textbox", { name: "Display name", exact: true })
  ).toBeVisible();
  await expect
    .poll(async () => {
      const tools = await page.webmcp.tools();
      return tools.map((tool) => tool.name).toSorted();
    })
    .toEqual(["act", "query", "snapshot"]);
  const found: unknown = await page.webmcp.callTool("query", {
    text: "Display name",
  });
  expect(found).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        component: "base-input",
        label: "Display name",
        actions: expect.arrayContaining(["setValue"]),
      }),
    ])
  );
  const edit = page.webmcp.callTool("act", {
    steps: [
      {
        ref: "Display name",
        action: "setValue",
        args: ["Native adapter draft"],
      },
    ],
  });
  await expect(edit).resolves.toMatchObject({ ok: true });
  await expect(
    page.getByRole("textbox", { name: "Display name", exact: true })
  ).toHaveValue("Native adapter draft");
  const ssl = page.webmcp.callTool("act", {
    steps: [{ ref: "SSL mode", action: "setValue", args: ["verify-full"] }],
  });
  await expect(ssl).resolves.toMatchObject({ ok: true });
  const snapshot: unknown = await page.webmcp.callTool("snapshot", {});
  expect(snapshot).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        component: "base-select",
        label: "SSL mode",
        value: "verify-full",
      }),
    ])
  );
  await expect(
    page.webmcp.callTool("act", {
      steps: [{ ref: "Save changes", action: "press" }],
    })
  ).resolves.toMatchObject({ ok: false });
  expect(writes).toBe(0);
});
