import type { Page } from "playwright/test";
import databaseLocale from "../fixtures/database-locale.fixture.json" with {
  type: "json",
};
import { adminGrants } from "../fixtures/permissions.fixture";
import { connectStreamResponse } from "../visual/connect-rpc.test-utils";
import { mockRpc, mockRpcStream } from "./rpc-network.test-utils";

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

const mockEmptyInstanceCatalog = async (page: Page) => {
  await mockRpc(page, "InstanceService/ListInstances", {
    instances: [],
    nextPageToken: "",
  });
};

const mockApiManagedConsoleConfig = async (page: Page) => {
  await mockRpc(page, "ConsoleService/GetConsoleConfig", {
    effectivePermissions: adminGrants,
    databaseStatus: { schemaVersion: 0, state: "STATE_NOT_CONFIGURED" },
    instanceManagementMode: "INSTANCE_MANAGEMENT_MODE_API",
  });
};

const sampleInstance = {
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

const sampleReportingInstance = {
  ...sampleInstance,
  config: {
    ...sampleInstance.config,
    host: "reporting.db.local",
  },
  displayName: "Reporting Postgres",
  labels: { env: "reporting" },
  name: "instances/reporting",
};

const sampleDatabase = {
  ...databaseLocale,
  displayName: "appdb",
  isSystemDatabase: false,
  name: "instances/production/databases/appdb",
  owner: "app_owner",
};

const sampleRoles: MockRole[] = [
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

const mockReadyOnboarding = async (page: Page) => {
  await mockRpc(page, "OnboardingService/GetOnboardingState", {
    appDatabaseStatus: { schemaVersion: 1, state: "STATE_READY" },
    availableMethods: [],
    configFilePath: "/tmp/querylane/config.yaml",
    homePath: "/tmp/querylane",
    isConfigured: true,
    isHomeWritable: true,
  });
};

const mockApiManagedReadyConsole = async (page: Page) => {
  await mockRpc(page, "ConsoleService/GetConsoleConfig", {
    effectivePermissions: adminGrants,
    databaseStatus: { schemaVersion: 1, state: "STATE_READY" },
    instanceManagementMode: "INSTANCE_MANAGEMENT_MODE_API",
  });
};

const mockConfigManagedReadyConsole = async (page: Page) => {
  await mockRpc(page, "ConsoleService/GetConsoleConfig", {
    effectivePermissions: adminGrants,
    databaseStatus: { schemaVersion: 1, state: "STATE_READY" },
    instanceManagementMode: "INSTANCE_MANAGEMENT_MODE_CONFIG",
  });
};

const mockInstanceCatalog = async (page: Page, instances: unknown[]) => {
  await mockRpc(page, "InstanceService/ListInstances", {
    instances,
    nextPageToken: "",
  });
};

const mockInstanceDetails = async (
  page: Page,
  instance: Record<string, unknown> = sampleInstance
) => {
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
};

const mockDatabases = async (page: Page, databases: unknown[] = []) => {
  await mockRpc(page, "DatabaseService/ListDatabases", {
    databases,
    nextPageToken: "",
  });
};

const mockDatabaseDetails = async (
  page: Page,
  database: Record<string, unknown> = sampleDatabase
) => {
  await mockRpc(page, "DatabaseService/GetDatabase", {
    database,
  });
};

const mockOverviewSupportData = async (page: Page) => {
  await mockRpc(page, "MetricsService/QueryMetrics", {});

  await mockRpc(page, "InstanceService/CheckInstanceHealth", {});

  await mockRpc(page, "ExtensionService/ListExtensions", { extensions: [] });

  await mockRpc(page, "SchemaService/ListSchemas", { schemas: [] });

  await mockRpc(page, "DatabaseService/GetDatabaseQueryInsights", {});

  await mockRpcStream(page, "SQLService/ExecuteQuery", {
    respond: () => connectStreamResponse([]),
  });
};

const mockRoles = async (page: Page, roles: MockRole[] = sampleRoles) => {
  const body = { nextPageToken: "", roles };

  await mockRpc(page, "RoleService/ListRoles", body);
};

const mockReadyEmptyApp = async (page: Page) => {
  await mockReadyOnboarding(page);

  await mockApiManagedReadyConsole(page);

  await mockInstanceCatalog(page, []);
};

const mockReadyAppWithInstance = async (page: Page) => {
  await mockReadyOnboarding(page);

  await mockApiManagedReadyConsole(page);

  await mockInstanceCatalog(page, [sampleInstance]);

  await mockInstanceDetails(page, sampleInstance);

  await mockDatabases(page, [sampleDatabase]);
};

const mockReadyAppWithDeletableInstance = async (page: Page) => {
  await mockReadyOnboarding(page);

  await mockApiManagedReadyConsole(page);

  await mockInstanceCatalog(page, [sampleInstance, sampleReportingInstance]);

  await mockInstanceDetails(page, sampleInstance);

  await mockDatabases(page, [sampleDatabase]);
};

export {
  mockApiManagedConsoleConfig,
  mockApiManagedReadyConsole,
  mockConfigManagedReadyConsole,
  mockDatabaseDetails,
  mockDatabases,
  mockEmptyInstanceCatalog,
  mockInstanceCatalog,
  mockInstanceDetails,
  mockOverviewSupportData,
  mockReadyAppWithDeletableInstance,
  mockReadyAppWithInstance,
  mockReadyEmptyApp,
  mockReadyOnboarding,
  mockRoles,
  sampleDatabase,
  sampleInstance,
  sampleReportingInstance,
};
