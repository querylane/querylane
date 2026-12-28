import type { Page, Route } from "playwright/test";
import { Permission } from "../../src/protogen/querylane/authz/v1alpha1/authorization_pb";
import { connectStreamBody } from "../visual/serve-service";

const JSON_HEADERS = { "Content-Type": "application/json" };

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface MockRoleMembership {
  adminOption?: boolean;
  grantor?: string;
  inheritOption?: boolean;
  roleName: string;
  setOption?: boolean;
}

interface MockRoleAttributes {
  bypassesRls: boolean;
  canCreateDatabase: boolean;
  canCreateRole: boolean;
  canLogin: boolean;
  canReplicate: boolean;
  connectionLimit: number;
  inheritsByDefault: boolean;
  isSuperuser: boolean;
}

interface MockRole {
  attributes: MockRoleAttributes;
  isSystemRole: boolean;
  memberOf: MockRoleMembership[];
  name: string;
  roleName: string;
}

const INTERNAL_SERVER_ERROR = 500;

export async function fulfillJson(
  route: Route,
  body: Record<string, unknown>,
  status = 200
) {
  await route.fulfill({
    body: JSON.stringify(body),
    headers: JSON_HEADERS,
    status,
  });
}

/**
 * Intercept a QueryLane Connect-protocol RPC and return proto3 JSON.
 * QueryLane currently uses Connect JSON encoding in the browser transport;
 * these smoke tests intentionally mock that wire format.
 */
export async function mockRpc(
  page: Page,
  method: string,
  body: Record<string, unknown>
) {
  await page.route(`**/${method}`, async (route) => {
    await fulfillJson(route, body);
  });
  await page.route(`**.${method}`, async (route) => {
    await fulfillJson(route, body);
  });
}

/**
 * Intercept a Connect RPC and build the response from the proto3 JSON request,
 * for fan-out calls whose answer depends on `parent` or other request fields.
 */
export async function mockRpcWith(
  page: Page,
  method: string,
  respond: (request: Record<string, unknown>) => Record<string, unknown>
) {
  async function handle(route: Route) {
    const request: unknown = route.request().postDataJSON();
    await fulfillJson(route, respond(isJsonObject(request) ? request : {}));
  }
  await page.route(`**/${method}`, handle);
  await page.route(`**.${method}`, handle);
}

export async function mockRpcOnce(
  page: Page,
  method: string,
  body: Record<string, unknown>
) {
  await page.route(
    `**/${method}`,
    async (route) => {
      await fulfillJson(route, body);
    },
    {
      times: 1,
    }
  );
  await page.route(
    `**.${method}`,
    async (route) => {
      await fulfillJson(route, body);
    },
    {
      times: 1,
    }
  );
}

export async function mockRpcError({
  page,
  method,
  message,
  status = INTERNAL_SERVER_ERROR,
}: {
  page: Page;
  method: string;
  message: string;
  status?: number;
}) {
  const body = { code: "internal", message };
  await page.route(`**/${method}`, async (route) => {
    await fulfillJson(route, body, status);
  });
  await page.route(`**.${method}`, async (route) => {
    await fulfillJson(route, body, status);
  });
}

export async function deferRpcError(
  page: Page,
  method: string,
  message: string
) {
  const started = Promise.withResolvers<void>();
  const reply = Promise.withResolvers<void>();
  async function handle(route: Route) {
    started.resolve();
    await reply.promise;
    await fulfillJson(
      route,
      { code: "internal", message },
      INTERNAL_SERVER_ERROR
    );
  }
  await page.route(`**/${method}`, handle);
  await page.route(`**.${method}`, handle);
  return { started: started.promise, fail: reply.resolve };
}

export async function mockEmptyInstanceCatalog(page: Page) {
  await mockRpc(page, "InstanceService/ListInstances", {
    instances: [],
    nextPageToken: "",
  });
}

export async function mockApiManagedConsoleConfig(page: Page) {
  await mockRpc(page, "ConsoleService/GetConsoleConfig", {
    effectivePermissions: Object.values(Permission).filter(
      (value): value is Permission =>
        typeof value === "number" && value !== Permission.UNSPECIFIED
    ),
    databaseStatus: { schemaVersion: 0, state: "STATE_NOT_CONFIGURED" },
    instanceManagementMode: "INSTANCE_MANAGEMENT_MODE_API",
  });
}

export const sampleInstance = {
  config: {
    database: "postgres",
    host: "db.local",
    password: "secret",
    port: 5432,
    sslMode: 3,
    username: "postgres",
  },
  connectionState: "CONNECTION_STATE_ACTIVE",
  displayName: "Production Postgres",
  labels: { env: "prod" },
  name: "instances/production",
};

export const sampleReportingInstance = {
  ...sampleInstance,
  config: {
    ...sampleInstance.config,
    host: "reporting.db.local",
  },
  displayName: "Reporting Postgres",
  labels: { env: "reporting" },
  name: "instances/reporting",
};

export const sampleDatabase = {
  characterSet: "UTF8",
  collation: "en_US.UTF-8",
  displayName: "appdb",
  isSystemDatabase: false,
  name: "instances/production/databases/appdb",
  owner: "app_owner",
};

export const sampleRoles: MockRole[] = [
  {
    attributes: {
      bypassesRls: false,
      canCreateDatabase: false,
      canCreateRole: false,
      canLogin: true,
      canReplicate: false,
      connectionLimit: -1,
      inheritsByDefault: true,
      isSuperuser: false,
    },
    isSystemRole: false,
    memberOf: [{ roleName: "app_writer" }],
    name: "instances/production/roles/app_user",
    roleName: "app_user",
  },
  {
    attributes: {
      bypassesRls: false,
      canCreateDatabase: false,
      canCreateRole: false,
      canLogin: true,
      canReplicate: true,
      connectionLimit: -1,
      inheritsByDefault: true,
      isSuperuser: false,
    },
    isSystemRole: false,
    memberOf: [],
    name: "instances/production/roles/replicator",
    roleName: "replicator",
  },
];

export async function mockReadyOnboarding(page: Page) {
  await mockRpc(page, "OnboardingService/GetOnboardingState", {
    appDatabaseStatus: { schemaVersion: 1, state: "STATE_READY" },
    availableMethods: [],
    configFilePath: "/tmp/querylane/config.yaml",
    homePath: "/tmp/querylane",
    isConfigured: true,
    isHomeWritable: true,
  });
}

export async function mockApiManagedReadyConsole(page: Page) {
  await mockRpc(page, "ConsoleService/GetConsoleConfig", {
    effectivePermissions: Object.values(Permission).filter(
      (value): value is Permission =>
        typeof value === "number" && value !== Permission.UNSPECIFIED
    ),
    databaseStatus: { schemaVersion: 1, state: "STATE_READY" },
    instanceManagementMode: "INSTANCE_MANAGEMENT_MODE_API",
  });
}

export async function mockConfigManagedReadyConsole(page: Page) {
  await mockRpc(page, "ConsoleService/GetConsoleConfig", {
    effectivePermissions: Object.values(Permission).filter(
      (value): value is Permission =>
        typeof value === "number" && value !== Permission.UNSPECIFIED
    ),
    databaseStatus: { schemaVersion: 1, state: "STATE_READY" },
    instanceManagementMode: "INSTANCE_MANAGEMENT_MODE_CONFIG",
  });
}

export async function mockInstanceCatalog(page: Page, instances: unknown[]) {
  await mockRpc(page, "InstanceService/ListInstances", {
    instances,
    nextPageToken: "",
  });
}

export async function mockInstanceDetails(
  page: Page,
  instance: Record<string, unknown> = sampleInstance
) {
  await mockRpc(page, "InstanceService/GetInstance", {
    instance,
    serverInfo: {
      maxConnections: 100,
      replicationRole: "REPLICATION_ROLE_PRIMARY",
      version: "PostgreSQL 16.3",
      versionNum: 160_003,
      versionShort: "16.3",
    },
  });
  await mockRpc(page, "InstanceService/GetInstanceOverview", {
    instanceOverview: {
      cache: { hitRatio: 0.97 },
      connections: { maxConnections: 100, totalConnections: 12 },
      storage: { totalSizeBytes: "104857600" },
    },
  });
}

export async function mockDatabases(page: Page, databases: unknown[] = []) {
  await mockRpc(page, "DatabaseService/ListDatabases", {
    databases,
    nextPageToken: "",
  });
}

export async function mockDatabaseDetails(
  page: Page,
  database: Record<string, unknown> = sampleDatabase
) {
  await mockRpc(page, "DatabaseService/GetDatabase", {
    database,
  });
}

/** Overview panels with no telemetry samples or auxiliary catalog entries. */
export async function mockOverviewSupportData(page: Page) {
  await mockRpc(page, "MetricsService/QueryMetrics", {});
  await mockRpc(page, "InstanceService/CheckInstanceHealth", {});
  await mockRpc(page, "ExtensionService/ListExtensions", { extensions: [] });
  await mockRpc(page, "SchemaService/ListSchemas", { schemas: [] });
  await mockRpc(page, "DatabaseService/GetDatabaseQueryInsights", {});
  await page.route("**.SQLService/ExecuteQuery", (route) =>
    route.fulfill({
      body: connectStreamBody([]),
      contentType: "application/connect+json",
    })
  );
}

export async function mockRoles(page: Page, roles: MockRole[] = sampleRoles) {
  const body = { nextPageToken: "", roles };
  await mockRpc(page, "RoleService/ListRoles", body);
  await mockRpc(page, "ListRoles", body);
}

export async function mockReadyEmptyApp(page: Page) {
  await mockReadyOnboarding(page);
  await mockApiManagedReadyConsole(page);
  await mockInstanceCatalog(page, []);
}

export async function mockReadyAppWithInstance(page: Page) {
  await mockReadyOnboarding(page);
  await mockApiManagedReadyConsole(page);
  await mockInstanceCatalog(page, [sampleInstance]);
  await mockInstanceDetails(page, sampleInstance);
  await mockDatabases(page, [sampleDatabase]);
}

export async function mockReadyAppWithDeletableInstance(page: Page) {
  await mockReadyOnboarding(page);
  await mockApiManagedReadyConsole(page);
  await mockInstanceCatalog(page, [sampleInstance, sampleReportingInstance]);
  await mockInstanceDetails(page, sampleInstance);
  await mockDatabases(page, [sampleDatabase]);
}
