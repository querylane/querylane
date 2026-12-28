import type { Page } from "playwright/test";
import { expect, test } from "./base";
import {
  deferRpcError,
  fulfillJson,
  mockDatabaseDetails,
  mockDatabases,
  mockInstanceCatalog,
  mockInstanceDetails,
  mockOverviewSupportData,
  mockReadyAppWithDeletableInstance,
  mockReadyEmptyApp,
  mockRpc,
  mockRpcWith,
  sampleDatabase,
  sampleInstance,
} from "./helpers";
import { readRpcRequestBody } from "./read-rpc-request-body";

const INVALID_DSN_RE = /Invalid DSN/iu;
const NEW_INSTANCE_URL_RE = /\/new-instance$/u;
const PRODUCTION_APPDB_EXPLORER_URL_RE =
  /\/instances\/production\/databases\/appdb\/explorer\/?$/u;

async function gotoCreateInstance(page: Page) {
  await test.step(
    "open instance creation",
    async () => {
      await mockReadyEmptyApp(page);
      await page.goto("/new-instance");
      await expect(
        page.getByRole("heading", { name: "Postgres server to manage" })
      ).toBeVisible();
    },
    { params: { catalog: "empty", path: "/new-instance" } }
  );
}

async function fillRequiredInstanceFields(page: Page) {
  await page.getByLabel("Display name").fill("Production Postgres");
  await page.getByLabel("Host").fill("db.local");
  await page.getByLabel("Port").fill("5432");
  await page.getByLabel("Database").fill("postgres");
  await page.getByLabel("Username").fill("postgres");
  await page.getByRole("textbox", { name: "Password" }).fill("secret");
}

async function mockTestConnection(page: Page) {
  await page.route("**/TestInstanceConnection", async (route) => {
    await fulfillJson(route, {});
  });
  await page.route("**.TestInstanceConnection", async (route) => {
    await fulfillJson(route, {});
  });
}

async function testConnection(page: Page) {
  await page.getByRole("button", { name: "Test connection" }).click();
  await expect(page.getByText("Connection successful.")).toBeVisible();
}

async function createInstanceAndReadRequest(page: Page) {
  const database = await page.getByLabel("Database").inputValue();
  const instance = {
    ...sampleInstance,
    config: { ...sampleInstance.config, database },
  };
  await mockInstanceCatalog(page, [instance]);
  await mockInstanceDetails(page, instance);
  await mockDatabases(page, []);
  // Slow discovery can open the submitted database before the empty list arrives.
  await mockDatabaseDetails(page, {
    ...sampleDatabase,
    displayName: database,
    name: `${instance.name}/databases/${database}`,
  });
  await mockTestConnection(page);
  const { promise, resolve } = Promise.withResolvers<Record<string, unknown>>();
  await mockRpcWith(page, "CreateInstance", (request) => {
    resolve(readRpcRequestBody(request));
    return { instance };
  });
  await testConnection(page);
  await page.getByRole("button", { name: "Create instance" }).click();
  return await promise;
}

test.beforeEach(async ({ page }) => {
  await mockOverviewSupportData(page);
});

test("new instance: validates required fields before submit", {
  tag: ["@feat:instances", "@flow:query"],
}, async ({ page }) => {
  await gotoCreateInstance(page);

  await page.getByRole("button", { name: "Test connection" }).click();

  await expect(page.getByText("Display name is required.")).toBeVisible();
});

test("new instance: invalid DSN shows inline error and keeps form editable", {
  tag: ["@feat:instances", "@flow:error"],
}, async ({ page }) => {
  await gotoCreateInstance(page);

  await page.getByLabel("Connection string").fill("not-a-postgres-dsn");
  await page.getByRole("button", { name: "Apply DSN" }).click();

  await expect(page.getByText(INVALID_DSN_RE)).toBeVisible();
  await expect(page.getByLabel("Display name")).toBeEditable();
});

test("new instance: DSN prefill populates connection fields", {
  tag: ["@feat:instances", "@flow:create"],
}, async ({ page }) => {
  await gotoCreateInstance(page);

  await page
    .getByLabel("Connection string")
    .fill("postgres://alice:s3cret@db.example.com:6543/app?sslmode=require");
  await page.getByRole("button", { name: "Apply DSN" }).click();

  await expect(page.getByLabel("Host")).toHaveValue("db.example.com");
  await expect(page.getByLabel("Port")).toHaveValue("6543");
  await expect(page.getByLabel("Database")).toHaveValue("app");
  await expect(page.getByLabel("Username")).toHaveValue("alice");
  await expect(page.getByRole("textbox", { name: "Password" })).toHaveValue(
    "s3cret"
  );
});

test("new instance: DSN SSL mode is sent with create request", {
  tag: ["@feat:instances", "@flow:create"],
}, async ({ page }) => {
  await gotoCreateInstance(page);
  await page.getByLabel("Display name").fill("Production Postgres");
  await page
    .getByLabel("Connection string")
    .fill(
      "postgres://alice:s3cret@db.example.com:6543/app?sslmode=verify-full"
    );
  await page.getByRole("button", { name: "Apply DSN" }).click();
  await expect(page.getByLabel("Host")).toHaveValue("db.example.com");
  await expect(page.getByLabel("Port")).toHaveValue("6543");
  await expect(page.getByLabel("Database")).toHaveValue("app");
  await expect(page.getByLabel("Username")).toHaveValue("alice");
  await expect(page.getByRole("textbox", { name: "Password" })).toHaveValue(
    "s3cret"
  );
  const createBody = await createInstanceAndReadRequest(page);

  expect(createBody["spec"]).toMatchObject({
    config: { sslMode: "SSL_MODE_VERIFY_FULL" },
  });
});

test("new instance: editing connection fields after test requires retest before create", {
  tag: ["@feat:instances", "@flow:update"],
}, async ({ page }) => {
  await gotoCreateInstance(page);
  await fillRequiredInstanceFields(page);
  await mockTestConnection(page);

  await testConnection(page);
  await expect(
    page.getByRole("button", { name: "Create instance" })
  ).toBeEnabled();

  await page.getByLabel("Host").fill("db.internal");

  await expect(page.getByText("Connection successful.")).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Create instance" })
  ).toBeDisabled();
});

test("new instance: empty list create flow returns to new instance after deleting an instance", {
  tag: ["@feat:instances", "@flow:create"],
}, async ({ page }) => {
  await mockReadyAppWithDeletableInstance(page);
  await page.goto("/instances/production/configuration");
  await page.route("**/DeleteInstance", async (route) => {
    await fulfillJson(route, {});
  });
  await page.route("**.DeleteInstance", async (route) => {
    await fulfillJson(route, {});
  });
  await expect(
    page.getByRole("button", { name: "Delete instance" }).first()
  ).toBeEnabled();
  await mockInstanceCatalog(page, []);

  await page.getByRole("button", { name: "Delete instance" }).first().click();
  await page
    .getByRole("alertdialog", { name: "Delete instance?" })
    .getByLabel("Type instances/production to confirm")
    .fill("instances/production");
  await page
    .getByRole("alertdialog", { name: "Delete instance?" })
    .getByRole("button", { name: "Delete instance" })
    .click();

  await expect(page).toHaveURL(NEW_INSTANCE_URL_RE);
  await expect(
    page.getByRole("heading", { name: "Postgres server to manage" })
  ).toBeVisible();
});

test("new instance: test connection sends standalone request and shows success", {
  tag: ["@feat:instances", "@flow:create"],
}, async ({ page }) => {
  await gotoCreateInstance(page);
  await fillRequiredInstanceFields(page);

  let connectionBody: Record<string, unknown> | undefined;
  await page.route("**/TestInstanceConnection", async (route) => {
    connectionBody = readRpcRequestBody(route.request().postDataJSON());
    await fulfillJson(route, {});
  });
  await page.route("**.TestInstanceConnection", async (route) => {
    connectionBody = readRpcRequestBody(route.request().postDataJSON());
    await fulfillJson(route, {});
  });

  await page.getByRole("button", { name: "Test connection" }).click();

  await expect(page.getByText("Connection successful.")).toBeVisible();
  expect(connectionBody?.["config"]).toMatchObject({
    host: "db.local",
    password: "secret",
  });
});

test("new instance: test connection API error clears on retry", {
  tag: ["@feat:instances", "@flow:error"],
}, async ({ page }) => {
  await gotoCreateInstance(page);
  await fillRequiredInstanceFields(page);
  await page.route("**/TestInstanceConnection", async (route) => {
    await fulfillJson(
      route,
      { code: "internal", message: "connection refused" },
      500
    );
  });
  await page.route("**.TestInstanceConnection", async (route) => {
    await fulfillJson(
      route,
      { code: "internal", message: "connection refused" },
      500
    );
  });

  await page.getByRole("button", { name: "Test connection" }).click();

  const failure = page.getByText("connection refused");
  await expect(failure).toBeVisible();
  await expect(page).toHaveURL(NEW_INSTANCE_URL_RE);

  await mockTestConnection(page);
  await testConnection(page);
  await expect(failure).toHaveCount(0);
  await expect(page.getByLabel("Host")).toHaveValue("db.local");
});

test("new instance: a failed create still notifies after leaving the form", {
  tag: ["@feat:instances", "@flow:error"],
}, async ({ page }) => {
  await mockReadyAppWithDeletableInstance(page);
  await page.goto("/new-instance");
  await fillRequiredInstanceFields(page);
  await mockTestConnection(page);
  await testConnection(page);
  const request = await deferRpcError(page, "CreateInstance", "create failed");
  await page.getByRole("button", { name: "Create instance" }).click();
  await request.started;
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Databases", exact: true })
  ).toBeVisible();
  request.fail();
  await expect(page.getByText("create failed", { exact: true })).toBeVisible();
});

test("new instance: API error keeps user on form with retryable feedback", {
  tag: ["@feat:instances", "@flow:error"],
}, async ({ page }) => {
  await gotoCreateInstance(page);
  await fillRequiredInstanceFields(page);
  await mockTestConnection(page);
  await page.route("**/CreateInstance", async (route) => {
    await fulfillJson(
      route,
      { code: "internal", message: "duplicate instance" },
      500
    );
  });
  await page.route("**.CreateInstance", async (route) => {
    await fulfillJson(
      route,
      { code: "internal", message: "duplicate instance" },
      500
    );
  });

  await testConnection(page);
  await page.getByRole("button", { name: "Create instance" }).click();

  const notice = page.getByTestId("create-instance-page").getByRole("alert");
  await expect(notice).toBeVisible();
  await expect(notice).toHaveText("duplicate instance");
  const message = page
    .getByRole("alert")
    .filter({ hasText: "duplicate instance" });
  await expect(message).toHaveCount(1);
  const create = page.getByRole("button", { name: "Create instance" });
  await expect(create).toBeEnabled();
  await expect(page).toHaveURL(NEW_INSTANCE_URL_RE);

  await mockSuccessfulCreation(page);
  await create.click();
  await expect(page).toHaveURL(PRODUCTION_APPDB_EXPLORER_URL_RE);
});

async function mockSuccessfulCreation(page: Page) {
  await mockInstanceCatalog(page, [sampleInstance]);
  await mockInstanceDetails(page, sampleInstance);
  await mockDatabases(page, [sampleDatabase]);
  await mockDatabaseDetails(page, sampleDatabase);
  await mockRpc(page, "SchemaService/ListSchemas", {
    nextPageToken: "",
    schemas: [
      {
        displayName: "public",
        isSystemSchema: false,
        name: "instances/production/databases/appdb/schemas/public",
        owner: "app_owner",
      },
    ],
  });
  await mockRpc(page, "ListTables", { nextPageToken: "", tables: [] });
  await mockRpc(page, "ListViews", { nextPageToken: "", views: [] });

  await page.route("**/CreateInstance", async (route) => {
    await fulfillJson(route, { instance: sampleInstance });
  });
  await page.route("**.CreateInstance", async (route) => {
    await fulfillJson(route, { instance: sampleInstance });
  });
}

test("new instance: successful create opens first database explorer", {
  tag: ["@smoke", "@feat:instances", "@flow:navigate"],
}, async ({ page }) => {
  await gotoCreateInstance(page);
  await fillRequiredInstanceFields(page);
  await mockTestConnection(page);
  await mockSuccessfulCreation(page);
  await testConnection(page);
  await page.getByRole("button", { name: "Create instance" }).click();

  await expect(page).toHaveURL(PRODUCTION_APPDB_EXPLORER_URL_RE);
});

test("new instance: validates port range before sending request", {
  tag: ["@feat:instances", "@flow:query"],
}, async ({ page }) => {
  await gotoCreateInstance(page);
  await fillRequiredInstanceFields(page);

  await page.getByLabel("Port").fill("70000");
  await page.getByRole("button", { name: "Test connection" }).click();

  await expect(
    page.getByText("Port must be between 1 and 65535.")
  ).toBeVisible();
});

test("new instance: advanced instance id and labels are sent on create", {
  tag: ["@feat:instances", "@flow:create"],
}, async ({ page }) => {
  await gotoCreateInstance(page);
  await fillRequiredInstanceFields(page);
  await page.getByRole("button", { name: "Show advanced options" }).click();
  await page.getByLabel("Instance ID (optional)").fill("production");
  await page.getByRole("button", { name: "Add label" }).click();
  await page.getByPlaceholder("Key").fill("env");
  await page.getByPlaceholder("Value").fill("prod");
  const createBody = await createInstanceAndReadRequest(page);

  expect(createBody["instanceId"]).toBe("production");
  expect(createBody["spec"]).toMatchObject({
    displayName: "Production Postgres",
    labels: { env: "prod" },
  });
});

test("new instance: advanced label requires a key before submit", {
  tag: ["@feat:instances", "@flow:query"],
}, async ({ page }) => {
  await gotoCreateInstance(page);
  await fillRequiredInstanceFields(page);

  await page.getByRole("button", { name: "Show advanced options" }).click();
  await page.getByRole("button", { name: "Add label" }).click();
  await page.getByPlaceholder("Value").fill("prod");
  await page.getByRole("button", { name: "Test connection" }).click();

  await expect(page.getByText("Label keys cannot be empty.")).toBeVisible();
  await expect(page).toHaveURL(NEW_INSTANCE_URL_RE);
});
