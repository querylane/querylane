import { expect, test } from "./browser.test-utils";
import {
  mockConfigManagedReadyConsole,
  mockDatabases,
  mockInstanceCatalog,
  mockInstanceDetails,
  mockOverviewSupportData,
  mockReadyAppWithDeletableInstance,
  mockReadyAppWithInstance,
  mockReadyOnboarding,
  mockRoles,
  sampleDatabase,
  sampleInstance,
  sampleReportingInstance,
} from "./querylane-rpc.fixture";
import {
  mockRpc,
  mockRpcResponse,
  mockRpcWith,
  waitForRpc,
} from "./rpc-network.test-utils";

const REPORTING_INSTANCE_URL = /\/instances\/reporting\/?$/u;

test.beforeEach(async ({ page }) => {
  await mockOverviewSupportData(page);
});

test("instance configuration: saves changed connection fields with field mask", {
  tag: ["@feat:instances", "@flow:update"],
}, async ({ page }) => {
  await mockReadyAppWithInstance(page);

  await mockRpc(page, "InstanceService/UpdateInstance", {
    instance: {
      ...sampleInstance,
      config: { ...sampleInstance.config, host: "db.internal" },
    },
  });

  await page.goto("/instances/production/configuration");

  await page.getByRole("textbox", { name: "Host" }).fill("db.internal");

  const saved = waitForRpc(page, "InstanceService/UpdateInstance");

  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByText("Instance configuration saved.")).toBeVisible();

  expect(await saved).toMatchObject({
    updateMask: "config.host",
    instance: { config: { host: "db.internal" }, name: "instances/production" },
  });
});

test("instance configuration: config-managed instances render read-only notice", {
  tag: ["@feat:instances", "@flow:update"],
}, async ({ page }) => {
  await mockReadyOnboarding(page);

  await mockConfigManagedReadyConsole(page);

  await mockInstanceCatalog(page, [sampleInstance]);

  await mockInstanceDetails(page, sampleInstance);

  await mockDatabases(page, [sampleDatabase]);

  await mockRpc(page, "ExtensionService/ListExtensions", {
    extensions: [{ installed: true }, { installed: false }],
  });

  await page.goto("/instances/production");

  const installed = page.getByText("1 extension", { exact: true });

  await expect(installed).toBeVisible();

  await mockRpcResponse(page, "ExtensionService/ListExtensions", () => {
    throw new Error("Configuration should reuse the installed extension count");
  });

  await page.getByRole("link", { name: "Configuration", exact: true }).click();

  await expect(page.getByText("Managed via configuration file")).toBeVisible();

  await expect(installed).toBeVisible();

  await expect(page.getByRole("textbox", { name: "Host" })).toBeDisabled();

  await expect(page.getByRole("button", { name: "Save changes" })).toBeHidden();

  await expect(
    page.getByRole("button", { name: "Delete instance" })
  ).toBeHidden();
});

test("instance configuration: delete requires its resource name and preserves the remaining instance", {
  tag: ["@feat:instances", "@flow:navigate"],
}, async ({ page }) => {
  await mockReadyAppWithDeletableInstance(page);

  let deleted = false;

  await mockRpcWith(page, "InstanceService/ListInstances", () => ({
    instances: deleted
      ? [sampleReportingInstance]
      : [sampleInstance, sampleReportingInstance],
    nextPageToken: "",
  }));

  await mockRpcWith(page, "InstanceService/GetInstance", ({ name }) => ({
    instance:
      name === sampleReportingInstance.name
        ? sampleReportingInstance
        : sampleInstance,
  }));

  await mockRpcWith(page, "DatabaseService/ListDatabases", ({ parent }) => ({
    databases: parent === sampleInstance.name ? [sampleDatabase] : [],
    nextPageToken: "",
  }));

  await mockRpcResponse(page, "InstanceService/DeleteInstance", () => {
    deleted = true;

    return Response.json({});
  });

  await page.goto("/instances/production/configuration");

  await page.getByRole("button", { name: "Delete instance" }).first().click();

  const dialog = page.getByRole("alertdialog", { name: "Delete instance?" });

  const confirmation = dialog.getByLabel(
    "Type instances/production to confirm"
  );

  const remove = dialog.getByRole("button", { name: "Delete instance" });

  await confirmation.fill("production");

  await expect(remove).toBeDisabled();

  await confirmation.fill("instances/production");

  const deletedInstance = waitForRpc(page, "InstanceService/DeleteInstance");

  await remove.click();

  expect(await deletedInstance).toMatchObject({ name: "instances/production" });

  await expect(page).toHaveURL(REPORTING_INSTANCE_URL);

  await expect(
    page.getByRole("heading", { name: "Reporting Postgres" })
  ).toBeVisible();

  await page.getByRole("link", { name: "Configuration" }).click();

  await expect(
    page.getByRole("button", { name: "Delete instance" })
  ).toBeDisabled();

  await expect(
    page.getByText("Querylane needs at least one registered instance.", {
      exact: false,
    })
  ).toBeVisible();
});

test("list columns: a stale column bookmark still shows every roles column", async ({
  page,
}) => {
  await mockReadyAppWithDeletableInstance(page);

  await mockRoles(page);

  const listed = waitForRpc(page, "RoleService/ListRoles");
  const staleColumns = JSON.stringify({ "instance-roles": ["login"] });

  await page.goto(
    `/instances/production/roles?columns=${encodeURIComponent(staleColumns)}`
  );

  const table = page.getByRole("table");

  await expect(table.getByRole("columnheader", { name: "Role" })).toBeVisible();

  await expect(
    table.getByRole("columnheader", { name: "Login" })
  ).toBeVisible();

  await expect(
    page.getByRole("button", { name: "Columns", exact: true })
  ).toHaveCount(0);

  expect(await listed).toMatchObject({
    readMask: expect.stringContaining("comment"),
  });
});
