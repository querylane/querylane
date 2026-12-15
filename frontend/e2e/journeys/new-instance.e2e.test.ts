import type { Page } from "playwright/test";
import { expect, test } from "./browser.test-utils";
import {
  mockDatabaseDetails,
  mockDatabases,
  mockInstanceDetails,
  mockOverviewSupportData,
  mockReadyEmptyApp,
  sampleDatabase,
  sampleInstance,
} from "./querylane-rpc.fixture";
import {
  mockRpc,
  mockRpcResponse,
  mockRpcWith,
  waitForRpc,
} from "./rpc-network.test-utils";

const DATABASE_EXPLORER =
  /\/instances\/production\/databases\/appdb\/explorer\/?(?:\?|$)/u;

const CREATE = "InstanceService/CreateInstance";
const STANDALONE_CONNECTION_TEST = "InstanceService/TestInstanceConnection";

const testConnection = async (page: Page) => {
  const request = waitForRpc(page, STANDALONE_CONNECTION_TEST);

  await page.getByRole("button", { name: "Test connection" }).click();

  await expect(page.getByText("Connection successful.")).toBeVisible();

  return await request;
};

test("creates an SSL-configured instance only after retesting edited credentials", {
  tag: ["@smoke", "@feat:instances", "@flow:create"],
}, async ({ page }) => {
  const instance = {
    ...sampleInstance,
    config: {
      ...sampleInstance.config,
      database: sampleDatabase.displayName,
      host: "db.internal",
      port: 6543,
      username: "alice",
    },
  };

  let creations = 0;

  await mockOverviewSupportData(page);

  await mockReadyEmptyApp(page);

  await mockRpcWith(page, "InstanceService/ListInstances", () => ({
    instances: creations > 0 ? [instance] : [],
    nextPageToken: "",
  }));

  await mockInstanceDetails(page, instance);

  await mockDatabases(page, [sampleDatabase]);

  await mockDatabaseDetails(page);

  const releaseRetest: PromiseWithResolvers<void> = Promise.withResolvers();
  let attempts = 0;

  await mockRpcResponse(page, STANDALONE_CONNECTION_TEST, async () => {
    attempts += 1;

    if (attempts === 2) {
      await releaseRetest.promise;
    }

    return Response.json({});
  });

  await mockRpc(page, "SchemaService/ListSchemas", {
    schemas: [
      {
        displayName: "public",
        name: "instances/production/databases/appdb/schemas/public",
        owner: "app_owner",
      },
    ],
  });

  await mockRpc(page, "TableService/ListTables", { tables: [] });

  await mockRpc(page, "ViewService/ListViews", { views: [] });

  await mockRpcResponse(page, CREATE, () => {
    creations += 1;

    return Response.json({ instance });
  });

  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Postgres server to manage" })
  ).toBeVisible();

  const create = page.getByRole("button", { name: "Create instance" });

  await test.step("apply the DSN and invalidate the first connection test with a host edit", async () => {
    await page.getByLabel("Display name").fill("Production Postgres");

    await page
      .getByLabel("Connection string")
      .fill(
        `postgres://alice:testing-only@db.example.com:6543/${sampleDatabase.displayName}?sslmode=verify-full`
      );

    await page.getByRole("button", { name: "Apply DSN" }).click();

    expect(await testConnection(page)).toMatchObject({
      config: { host: "db.example.com", port: 6543, username: "alice" },
    });

    await expect(create).toBeEnabled();

    await page.getByLabel("Host").fill("db.internal");

    await expect(create).toBeDisabled();
  });

  await test.step("discard a late successful test if credentials were edited in flight", async () => {
    const retest = page.getByRole("button", { name: "Test connection" });
    const inFlight = waitForRpc(page, STANDALONE_CONNECTION_TEST);

    try {
      await retest.click();

      await inFlight;

      await page.getByLabel("Host").fill("db.changed");

      await page.getByLabel("Host").fill("db.internal");
    } finally {
      releaseRetest.resolve();
    }

    await expect(retest).toBeEnabled();

    await expect(page.getByText("Connection successful.")).toHaveCount(0);

    await expect(create).toBeDisabled();

    expect(await testConnection(page)).toMatchObject({
      config: { host: "db.internal", sslMode: "SSL_MODE_VERIFY_FULL" },
    });
  });

  await test.step("coalesce repeated activation during validation and open the database explorer", async () => {
    const request = waitForRpc(page, CREATE);

    await expect(create).toBeEnabled();

    await create.evaluate((button) => {
      if (!(button instanceof HTMLButtonElement)) {
        throw new TypeError("Missing create button");
      }

      button.click();

      button.click();
    });

    expect(await request).toMatchObject({
      spec: {
        config: {
          database: sampleDatabase.displayName,
          host: "db.internal",
          sslMode: "SSL_MODE_VERIFY_FULL",
        },
        displayName: "Production Postgres",
      },
    });

    await expect(page).toHaveURL(DATABASE_EXPLORER);

    await expect(page.getByRole("heading", { name: "public" })).toBeVisible();

    expect(creations).toBe(1);
  });
});
