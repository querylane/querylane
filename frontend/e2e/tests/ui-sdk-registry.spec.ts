import { accessMapFixture } from "../../src/test/fixtures/role-fixtures";
import { mockRolesScreen } from "../visual/role-fixtures";
import { expect, test } from "./base";

const VIEW_BUTTON = /^View/u;

test.use({ launchOptions: { args: ["--enable-features=WebMCP"] } });

test("the vendored Roles switch uses native discovery and approval", async ({
  page,
}) => {
  await mockRolesScreen(page, accessMapFixture());
  await page.goto("/instances/production/roles?tab=map");
  await page.getByRole("button", { name: "View", exact: true }).click();
  const input = page.getByRole("switch", {
    name: "Direct grants",
    exact: true,
  });
  await expect(input).toBeChecked();
  await input.press("Space");
  await expect(input).not.toBeChecked();
  await expect
    .poll(async () => {
      const tools = await page.webmcp.tools();
      return tools.map((tool) => tool.name).toSorted();
    })
    .toEqual(["act", "query", "snapshot"]);
  const found: unknown = await page.webmcp.callTool("query", {
    text: "Direct grants",
  });
  expect(found).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        component: "switch",
        label: "Direct grants",
        actions: expect.arrayContaining(["setChecked"]),
      }),
    ])
  );
  const request = page.webmcp.callTool("act", {
    steps: [{ ref: "Direct grants", action: "setChecked", args: [true] }],
  });
  const approval = page.getByRole("dialog", {
    name: "Approve one agent action?",
  });
  await expect(approval).toBeVisible();
  await approval.getByRole("button", { name: "Approve action" }).click();
  await expect(request).resolves.toMatchObject({ ok: true });
  const panel = page.getByRole("dialog", { name: "Access filters" });
  if (!(await panel.isVisible())) {
    await page.getByRole("button", { name: VIEW_BUTTON }).click();
  }
  await expect(input).toBeChecked();
});
