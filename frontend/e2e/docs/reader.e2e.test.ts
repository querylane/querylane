import { expect, test } from "playwright/test";

const SEARCH = /^Search/u;
const NO_RESULTS = /No results/u;
const CONFIGURE = /^Configure Querylane/u;
const INSTANCE_NAME = /^name string/u;

test("read the quickstart and search without leaving the docs", async ({
  page,
}) => {
  await page.goto("/get-started");

  await expect(
    page.getByRole("heading", { name: "Quickstart", exact: true })
  ).toBeVisible();

  await page.getByRole("button", { name: SEARCH }).click();

  const search = page.getByRole("combobox");

  await search.fill("zzzz-no-querylane-results");

  await expect(page.getByText(NO_RESULTS)).toBeVisible();

  await search.fill("configure");

  await page.getByRole("option", { name: CONFIGURE }).click();

  await expect(
    page.getByRole("heading", { name: "Configure Querylane", exact: true })
  ).toBeVisible();
});

test("Go request stays synchronized with playground input", async ({
  page,
}) => {
  await page.goto("/api/instance/instance-service-get-instance");

  await page.getByText("Try it", { exact: true }).click();

  await page
    .getByRole("textbox", { name: "Custom base URL" })
    .fill("https://api.example.com");

  await page
    .getByRole("textbox", { name: INSTANCE_NAME })
    .fill("instances/docs-demo");

  await page.getByRole("tab", { name: "Go", exact: true }).click();

  const sample = page.getByRole("tabpanel", { name: "Go", exact: true });

  await expect(sample).toContainText("instances/docs-demo");

  await expect(sample).toContainText(
    "https://api.example.com/querylane.console.v1alpha1.InstanceService/GetInstance"
  );

  await expect(sample).toContainText("Connect-Protocol-Version");
});

test("request samples preserve edits made while the playground loads", async ({
  page,
}) => {
  const {
    promise: clientReady,
    resolve: releaseClient,
  }: PromiseWithResolvers<void> = Promise.withResolvers();

  await page.route("**/playground-client.*.js", async (route) => {
    const response = await route.fetch();

    await clientReady;

    await route.fulfill({ response });
  });

  try {
    await page.goto("/api/instance/instance-service-get-instance");

    await page.getByRole("tab", { name: "Go", exact: true }).click();

    const clientRequested = page.waitForRequest("**/playground-client.*.js");

    await page.getByText("Try it", { exact: true }).click();

    await clientRequested;

    await page
      .getByRole("textbox", { name: INSTANCE_NAME })
      .fill("instances/early-edit");

    releaseClient();

    await expect(
      page.getByRole("tabpanel").filter({ hasText: "package main" })
    ).toContainText("instances/early-edit");
  } finally {
    releaseClient();
  }
});
