import { create } from "@bufbuild/protobuf";
import { timestampDate } from "@bufbuild/protobuf/wkt";
import type { Page } from "playwright/test";
import { Permission } from "../../src/protogen/querylane/authz/v1alpha1/authorization_pb";
import {
  MetricId,
  MetricsService,
  QueryMetricsResponseSchema,
} from "../../src/protogen/querylane/console/v1alpha1/metrics_pb";
import {
  CONSOLE_DATABASE_ID,
  CONSOLE_FIXED_NOW,
} from "../fixtures/console-resource.fixture";
import {
  dataViewerGrants,
  demoGrants,
  instanceViewerGrants,
  serveRestrictedConsole,
} from "../fixtures/permissions.fixture";
import { workbenchQueryMessages } from "../fixtures/sql-workbench.fixture";
import {
  connectStreamResponse,
  serveService,
} from "../visual/connect-rpc.test-utils";
import {
  ACTIVITY_URL,
  DATABASE_URL,
  INSTANCE_URL,
  mockConsoleResources,
} from "../visual/console/console-resource.fixture";
import { expect, test } from "./browser.test-utils";
import { mockDataExplorerApp } from "./data-explorer.fixture";
import { mockOverviewSupportData } from "./querylane-rpc.fixture";
import {
  mockRpc,
  mockRpcResponse,
  mockRpcStream,
  waitForRpc,
} from "./rpc-network.test-utils";

const RUN_BUTTON = /^Run/u;
const SCHEMA_NAME = /^Default schema/u;
const SEARCH_DEBOUNCE_WINDOW_MS = 250;
const ANNOUNCEMENT_WINDOW_MS = 650;

const privateDatabaseRpcs = [
  "DatabaseService/ListDatabases",
  "DatabaseService/GetDatabase",
] as const;

const privateInstanceRpcs = [
  ...privateDatabaseRpcs,
  "InstanceService/GetInstanceOverview",
  "InstanceService/CheckInstanceHealth",
  "InstanceService/CheckInstanceActivity",
  "ExtensionService/ListExtensions",
] as const;

const rejectRestrictedReads = async (
  page: Page,
  methods: readonly Parameters<typeof mockRpcResponse>[1][]
) => {
  await Promise.all(
    methods.map(async (method) => {
      await mockRpcResponse(page, method, () => {
        throw new Error(`Viewer must not request ${method}`);
      });
    })
  );
};

const privatePaletteRpcs = [
  ...privateDatabaseRpcs,
  "SchemaService/ListSchemas",
  "TableService/ListTables",
  "ViewService/ListViews",
  "RoleService/ListRoles",
] as const;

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

  await serveRestrictedConsole(page, demoGrants, { publicDemo: true });

  await page.goto(INSTANCE_URL);

  const row = page.getByRole("row").filter({ hasText: "api-gateway" });

  await expect(row.getByRole("cell", { name: "7", exact: true })).toHaveCount(
    2
  );

  await page.goto(ACTIVITY_URL);

  await expect(
    page.getByText(
      "Viewing individual sessions is disabled on this public demo."
    )
  ).toBeVisible();
});

test("refreshing an instance only requests data the viewer may read", async ({
  page,
}) => {
  await mockConsoleResources(page);

  await serveRestrictedConsole(page, instanceViewerGrants);

  await rejectRestrictedReads(page, [
    ...privateInstanceRpcs,
    "MetricsService/QueryMetrics",
  ]);

  await page.goto(INSTANCE_URL);

  const refresh = page.getByRole("button", {
    name: "Refresh data",
    exact: true,
  });

  await expect(refresh).toBeEnabled();

  let detailReads = 0;

  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/GetInstance")) {
      detailReads += 1;
    }
  });

  const instance = waitForRpc(page, "InstanceService/GetInstance");

  await refresh.click();

  expect(await instance).toMatchObject({ name: INSTANCE_URL.slice(1) });

  await expect(refresh).toBeEnabled();

  await expect(
    page.getByText("Browsing databases isn't included in your access.")
  ).toBeVisible();

  await expect(
    page.getByText("Viewing historical metrics isn't included in your access.")
  ).toBeVisible();

  await expect(
    page.getByText(
      "Live health and connection data isn't included in your access."
    )
  ).toBeVisible();

  expect(detailReads).toBe(1);
});

test("a metrics viewer gets fresh storage trends without live activity or duplicate reads", async ({
  page,
}) => {
  await mockConsoleResources(page);

  await serveRestrictedConsole(page, [
    ...instanceViewerGrants,
    Permission.METRICS_READ,
  ]);

  await rejectRestrictedReads(page, privateInstanceRpcs);

  const now = CONSOLE_FIXED_NOW.getTime();
  const hour = 3_600_000;
  const next = now + 60_000;
  const remaining = new Set([now, now - hour, next, next - hour]);

  await serveService(page, MetricsService, {
    queryMetrics: ({ interval, comparison }) => {
      const end = interval?.endTime;

      if (!(end && remaining.delete(timestampDate(end).getTime()))) {
        throw new Error("Unexpected or duplicate metrics window");
      }

      return create(QueryMetricsResponseSchema, {
        series: comparison
          ? [
              {
                metric: MetricId.STORAGE_TOTAL_BYTES,
                delta: {
                  previousAvailable: true,
                  percentChange:
                    timestampDate(end).getTime() === next ? 17 : 12,
                },
              },
            ]
          : [],
      });
    },
  });

  await page.goto(INSTANCE_URL);

  await expect(page.getByText("+12% 1h")).toBeVisible();

  await expect(
    page.getByText(
      "Live health and connection data isn't included in your access."
    )
  ).toBeVisible();

  await page.clock.setFixedTime(new Date(next));

  await page.getByRole("button", { name: "Refresh data", exact: true }).click();

  await expect(page.getByText("+17% 1h")).toBeVisible();

  await expect.poll(() => remaining.size).toBe(0);
});

test("a connection URL cannot load an instance before its read grant", async ({
  page,
}) => {
  await mockConsoleResources(page);

  await serveRestrictedConsole(page, [Permission.INSTANCES_CONNECTION_READ]);

  await rejectRestrictedReads(page, [
    ...privateInstanceRpcs,
    "InstanceService/ListInstances",
    "InstanceService/GetInstance",
    "MetricsService/QueryMetrics",
  ]);

  await page.goto(`${INSTANCE_URL}/configuration`);

  await expect(
    page.getByText("Viewing instance details isn't included in your access.")
  ).toBeVisible();
});

test("the connections ledger explains when there are no client connections", async ({
  page,
}) => {
  await mockConsoleResources(page);

  await mockRpc(page, "InstanceService/CheckInstanceHealth", {
    health: { connectionActivity: { maxConnections: 50 } },
  });

  await page.goto(INSTANCE_URL);

  await expect(
    page.getByRole("cell", { name: "No client connections right now." })
  ).toBeVisible();
});

test("catalog navigation skips restricted data and does not check notices without diagnostics", async ({
  page,
}) => {
  await mockOverviewSupportData(page);

  await mockDataExplorerApp(page);

  await serveRestrictedConsole(page, [
    ...instanceViewerGrants,
    Permission.CATALOG_READ,
    Permission.SQL_EXPLAIN,
  ]);

  await rejectRestrictedReads(page, [
    "TableDataService/ReadRows",
    "ExtensionService/ListExtensions",
    "DatabaseService/GetDatabaseQueryInsights",
    "SQLService/ExplainQuery",
    "MetricsService/QueryMetrics",
  ]);

  await mockRpcStream(page, "SQLService/ExecuteQuery", {
    respond: () => {
      throw new Error(
        "Catalog browsing must not execute SQL for a catalog-only viewer"
      );
    },
  });

  const database = "/instances/production/databases/appdb";

  await page.goto(database);

  await expect(
    page.getByText(
      "Browsing other database objects isn't included in your access."
    )
  ).toBeVisible();

  await page.getByRole("link", { name: "orders" }).click();

  await expect(
    page.getByText("Reading table rows isn't included in your access.")
  ).toBeVisible();

  const summary = page.getByRole("paragraph").filter({ hasText: "3 columns" });

  await expect(summary).toBeVisible();

  await expect(summary).not.toContainText("Last fetched");

  await page.getByRole("tab", { name: "Columns" }).click();

  await expect(
    page.getByRole("tabpanel").getByText("payload", { exact: true })
  ).toBeVisible();

  await expect(summary).toContainText("Last fetched");

  await page.goto(
    `${database}/explorer?schema=public&category=views&name=active_accounts`
  );

  await expect(
    page.getByText("Customers with an active subscription")
  ).toBeVisible();

  await expect(
    page.getByRole("button", { name: "Check database notices" })
  ).toHaveCount(0);

  await page.goto(`${database}/extensions`);

  await expect(
    page.getByText("Browsing extensions isn't included in your access.")
  ).toBeVisible();
});

test("SQL works without catalog access and denied role URLs do not load the role list", async ({
  page,
}) => {
  await mockConsoleResources(page);

  await serveRestrictedConsole(page, [
    ...instanceViewerGrants,
    Permission.SQL_QUERY,
  ]);

  await rejectRestrictedReads(page, privatePaletteRpcs);

  await mockRpcStream(page, "SQLService/ExecuteQuery", {
    respond: () =>
      connectStreamResponse(workbenchQueryMessages({ notices: [] })),
  });

  await page.goto(`${DATABASE_URL}/workbench`);

  await page
    .getByRole("textbox", { name: "SQL editor, Query 1" })
    .fill("SELECT * FROM shipping.shipments;");

  await expect(page.getByRole("button", { name: SCHEMA_NAME })).toHaveCount(0);

  await page.getByRole("button", { name: RUN_BUTTON }).click();

  await expect(page.getByText("ML-2026-048292", { exact: true })).toBeVisible();

  await page.goto(`${INSTANCE_URL}/roles/app_user`);

  await expect(
    page.getByText("Browsing roles isn't included in your access.")
  ).toBeVisible();

  await expect(
    page.getByRole("navigation", { name: "Breadcrumb" })
  ).toContainText("app_user");
});

test("a viewer cannot open the SQL workbench through a deep link", async ({
  page,
}) => {
  await mockConsoleResources(page);

  await serveRestrictedConsole(page, dataViewerGrants);

  await page.goto(`${DATABASE_URL}/workbench`);

  await expect(
    page.getByText("Running SQL isn't included in your access.")
  ).toBeVisible();

  await expect(
    page.getByRole("button", { name: "Open example query" })
  ).toHaveCount(0);
});

test("the command palette announces allowed matches without requesting restricted data", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-06-15T12:00:00Z") });

  await mockConsoleResources(page);

  await serveRestrictedConsole(page, instanceViewerGrants);

  await rejectRestrictedReads(page, privatePaletteRpcs);

  await page.goto(DATABASE_URL);

  await expect(
    page.getByText("The database overview isn't included in your access.")
  ).toBeVisible();

  const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });

  const alias = `Database: ${CONSOLE_DATABASE_ID}`;

  await expect(breadcrumb.getByLabel(alias)).toBeVisible();

  await expect(breadcrumb.getByRole("button", { name: alias })).toHaveCount(0);

  await expect(page.getByRole("combobox", { name: alias })).toBeDisabled();

  await page.getByRole("button", { name: "Search or jump to" }).click();

  const dialog = page.getByRole("dialog", { name: "Search or jump to" });

  await expect(
    dialog.getByText("Instance overview", { exact: true })
  ).toBeVisible();

  await expect(dialog.getByText("SQL workbench", { exact: true })).toHaveCount(
    0
  );

  await expect(dialog.getByText("Data Explorer", { exact: true })).toHaveCount(
    0
  );

  await expect(dialog.getByText("Roles", { exact: true })).toHaveCount(0);

  await page.clock.pauseAt(new Date("2026-06-15T12:01:00Z"));

  const search = dialog.getByRole("combobox", {
    name: "Search tables, screens, roles, or saved queries",
  });

  const announcements = page.getByRole("status");

  await search.fill("Instance overview");

  await page.clock.runFor(ANNOUNCEMENT_WINDOW_MS);

  await expect(announcements.filter({ hasText: "1 result" })).toHaveText(
    "1 result"
  );

  await search.fill("shipments");

  await page.clock.runFor(SEARCH_DEBOUNCE_WINDOW_MS);

  await expect(
    dialog.getByText("No matches: try a table or role name")
  ).toBeVisible();

  await search.press("Escape");

  await page.clock.runFor(ANNOUNCEMENT_WINDOW_MS);

  await expect(dialog).toBeHidden();

  await expect(announcements.filter({ hasText: "No results" })).toHaveCount(0);
});
