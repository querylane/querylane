import { Permission } from "../../src/protogen/querylane/authz/v1alpha1/authorization_pb";
import {
  ACTIVITY_URL,
  DATABASE_URL,
  INSTANCE_URL,
  mockConsoleResources,
} from "../visual/console-resource.fixture";
import { expect, test } from "./browser.test-utils";
import { mockRpc } from "./rpc-network.test-utils";

test("demo visitors see application counts while individual sessions stay private", async ({
  page,
}) => {
  const activity = {
    activeConnections: 7,
    totalConnections: 7,
    maxConnections: 100,
    byApplication: [
      {
        applicationName: "api-gateway",
        activeConnections: 7,
        totalConnections: 7,
      },
    ],
  };
  await mockConsoleResources(page, { activity });
  await mockRpc(page, "InstanceService/CheckInstanceHealth", {
    health: { connectionActivity: activity },
  });
  await mockRpc(page, "ConsoleService/GetConsoleConfig", {
    databaseStatus: { schemaVersion: 1, state: "STATE_READY" },
    instanceManagementMode: "INSTANCE_MANAGEMENT_MODE_CONFIG",
    publicDemo: true,
    effectivePermissions: [
      Permission.INSTANCES_READ,
      Permission.ACTIVITY_READ,
      Permission.METRICS_READ,
      Permission.CATALOG_READ,
    ],
  });
  await page.goto(INSTANCE_URL);
  const row = page.getByRole("row").filter({ hasText: "api-gateway" });
  await expect(row).toBeVisible();
  await expect(row).toContainText("7");
  await page.goto(ACTIVITY_URL);
  await expect(
    page.getByText(
      "Viewing individual sessions is disabled on this public demo."
    )
  ).toBeVisible();
});

test("a viewer cannot open the SQL workbench through a deep link", async ({
  page,
}) => {
  await mockConsoleResources(page);
  await mockRpc(page, "ConsoleService/GetConsoleConfig", {
    databaseStatus: { schemaVersion: 1, state: "STATE_READY" },
    instanceManagementMode: "INSTANCE_MANAGEMENT_MODE_CONFIG",
    effectivePermissions: [
      Permission.INSTANCES_READ,
      Permission.CATALOG_READ,
      Permission.DATA_READ,
    ],
  });
  await page.goto(`${DATABASE_URL}/workbench`);
  await expect(
    page.getByText("Running SQL isn't included in your access.")
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open example query" })
  ).toHaveCount(0);
});

test("example queries open in a new tab without running", async ({ page }) => {
  await mockConsoleResources(page);
  await mockRpc(page, "SQLService/ValidateQuery", {});
  let runs = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/ExecuteQuery")) {
      runs += 1;
    }
  });
  await page.goto(`${DATABASE_URL}/workbench`);
  await page.getByRole("button", { name: "Open example query" }).click();
  await page.getByRole("menuitem", { name: "Running sales total" }).click();
  await expect(page.locator(".cm-content")).toContainText("running_total");
  expect(runs).toBe(0);
});
