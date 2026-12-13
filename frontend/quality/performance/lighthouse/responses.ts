import { isNonEmptyString } from "../../../src/lib/value-guards";

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

const sampleInstance = {
  config: {
    database: "postgres",
    host: "db.local",
    password: "secret",
    port: 5432,
    sslMode: "SSL_MODE_REQUIRE",
    username: "postgres",
  },
  connectionState: "CONNECTION_STATE_ACTIVE",
  displayName: "Production Postgres",
  labels: { env: "prod" },
  name: "instances/production",
};

const sampleDatabase = {
  characterSet: "UTF8",
  collation: "en_US.UTF-8",
  displayName: "appdb",
  isSystemDatabase: false,
  name: "instances/production/databases/appdb",
  owner: "app_owner",
};

const schemaRows = [
  {
    displayName: "public",
    isSystemSchema: false,
    name: "instances/production/databases/appdb/schemas/public",
    owner: "app_owner",
  },
  {
    displayName: "billing",
    isSystemSchema: false,
    name: "instances/production/databases/appdb/schemas/billing",
    owner: "billing_owner",
  },
];

const ordersTable = {
  displayName: "orders",
  name: "instances/production/databases/appdb/schemas/public/tables/orders",
  rowCount: "25",
  sizeBytes: "4096",
  tableType: "TABLE_TYPE_BASE_TABLE",
};

const orderColumns = [
  {
    columnName: "id",
    dataType: "DATA_TYPE_INTEGER",
    isNullable: false,
    isPrimaryKey: true,
    mayTruncate: false,
    rawType: "integer",
  },
  {
    columnName: "email",
    dataType: "DATA_TYPE_STRING",
    isNullable: false,
    mayTruncate: false,
    rawType: "text",
  },
  {
    columnName: "payload",
    dataType: "DATA_TYPE_JSON",
    isNullable: true,
    mayTruncate: true,
    rawType: "jsonb",
  },
];

const orderIndexes = [
  {
    includedColumns: [],
    indexName: "orders_pkey",
    isPrimary: true,
    isUnique: true,
    keyColumns: ["id"],
    method: "btree",
    sizeBytes: "16384",
  },
  {
    includedColumns: [],
    indexName: "orders_email_idx",
    isPrimary: false,
    isUnique: false,
    keyColumns: ["email"],
    method: "btree",
    sizeBytes: "8192",
  },
];

const orderConstraints = [
  {
    columnNames: ["id"],
    constraintName: "orders_pkey",
    definition: "PRIMARY KEY (id)",
    referencedColumnNames: [],
    referencedTable: "",
    type: "CONSTRAINT_TYPE_PRIMARY_KEY",
  },
];

const orderPolicies = [
  {
    checkExpression: "customer_id = current_setting('app.customer_id')::int",
    command: "POLICY_COMMAND_SELECT",
    mode: "POLICY_MODE_PERMISSIVE",
    policyName: "orders_customer_read_policy",
    roles: ["app_reader"],
    usingExpression: "customer_id = current_setting('app.customer_id')::int",
  },
];

const orderTriggers = [
  {
    enabled: true,
    events: ["INSERT", "UPDATE"],
    functionName: "audit_orders",
    timing: "AFTER",
    triggerName: "orders_audit_trigger",
  },
];

const LIGHTHOUSE_MOCK_RESPONSES = {
  "ConsoleService/GetConsoleConfig": {
    databaseStatus: { schemaVersion: 1, state: "STATE_READY" },
    instanceManagementMode: "INSTANCE_MANAGEMENT_MODE_API",
    effectivePermissions: [
      "PERMISSION_INSTANCES_READ",
      "PERMISSION_CATALOG_READ",
      "PERMISSION_DATA_READ",
    ],
  },
  "DatabaseService/GetDatabase": { database: sampleDatabase },
  "DatabaseService/ListDatabases": {
    databases: [sampleDatabase],
    nextPageToken: "",
  },
  "InstanceService/GetInstance": {
    instance: sampleInstance,
    serverInfo: {
      maxConnections: 100,
      replicationRole: "REPLICATION_ROLE_PRIMARY",
      version: "PostgreSQL 16.3",
      versionNum: 160_003,
      versionShort: "16.3",
    },
  },
  "InstanceService/GetInstanceOverview": {
    instanceOverview: {
      cache: { hitRatio: 0.97 },
      connections: { maxConnections: 100, totalConnections: 12 },
      storage: { totalSizeBytes: "104857600" },
    },
  },
  "InstanceService/ListInstances": {
    instances: [sampleInstance],
    nextPageToken: "",
  },
  "OnboardingService/GetOnboardingState": {
    appDatabaseStatus: { schemaVersion: 1, state: "STATE_READY" },
    availableMethods: [],
    configFilePath: "/tmp/querylane/config.yaml",
    homePath: "/tmp/querylane",
    isConfigured: true,
    isHomeWritable: true,
  },
  "SchemaService/GetSchema": { schema: schemaRows[0] },
  "SchemaService/ListSchemas": {
    nextPageToken: "",
    schemas: schemaRows,
  },
  "TableDataService/ReadRows": {
    nextPageToken: "",
    resultSet: {
      columns: orderColumns,
      observedAt: "2026-05-20T10:00:00Z",
      paginationStrategy: "PAGINATION_STRATEGY_KEYSET",
      rowCount: { status: "STATUS_AVAILABLE", value: "2" },
      rowIdentity: { columnNames: ["id"], source: "SOURCE_PRIMARY_KEY" },
      rows: [
        {
          rowKey: "orders/1",
          values: [
            { value: { int64Value: "1" } },
            { value: { stringValue: "ada@example.com" } },
            { value: { jsonValue: '{"preview":true}' } },
          ],
        },
        {
          rowKey: "orders/2",
          values: [
            { value: { int64Value: "2" } },
            { value: { stringValue: "grace@example.com" } },
            { value: { jsonValue: '{"preview":false}' } },
          ],
        },
      ],
    },
  },
  "TableService/GetTable": { table: ordersTable },
  "TableService/GetTablePartitionMetadata": {
    partitionMetadata: {
      childPartitions: [],
      parentTable: "",
      partitionBound: "",
      partitionCount: 0,
      partitionKey: "",
    },
  },
  "TableService/ListTableColumns": { columns: orderColumns },
  "TableService/ListTableConstraints": { constraints: orderConstraints },
  "TableService/ListTableIndexes": { indexes: orderIndexes },
  "TableService/ListTablePolicies": { policies: orderPolicies },
  "TableService/ListTables": {
    nextPageToken: "",
    tables: [ordersTable],
  },
  "TableService/ListTableTriggers": { triggers: orderTriggers },
  "ViewService/GetView": {
    view: {
      comment: "Customers with an active subscription",
      displayName: "active_accounts",
      name: "instances/production/databases/appdb/schemas/public/views/active_accounts",
      owner: "analytics_owner",
      viewType: "VIEW_TYPE_STANDARD",
    },
  },
  "ViewService/ListViews": { nextPageToken: "", views: [] },
} as const;

const MOCK_RPC_PATH_SEGMENT_COUNT = 2;

const serializedMockResponses = new Map(
  Object.entries(LIGHTHOUSE_MOCK_RESPONSES).map(
    ([method, body]) => [method, JSON.stringify(body)] as const
  )
);

function findLighthouseMockBody(url: string) {
  let pathname: string;

  try {
    ({ pathname } = new URL(url));
  } catch {
    return undefined;
  }

  const [servicePath, methodName] = pathname
    .split("/")
    .filter(Boolean)
    .slice(-MOCK_RPC_PATH_SEGMENT_COUNT);

  if (!(isNonEmptyString(servicePath) && isNonEmptyString(methodName))) {
    return undefined;
  }

  const serviceName = servicePath.split(".").at(-1);

  if (!isNonEmptyString(serviceName)) {
    return undefined;
  }

  return serializedMockResponses.get(`${serviceName}/${methodName}`);
}

function createLighthouseMockResponse(request: Request) {
  if (request.method !== "POST") {
    return undefined;
  }

  const body = findLighthouseMockBody(request.url);

  if (body === undefined) {
    return undefined;
  }

  return new Response(body, { headers: JSON_HEADERS });
}

export {
  createLighthouseMockResponse,
  findLighthouseMockBody,
  JSON_HEADERS,
  LIGHTHOUSE_MOCK_RESPONSES,
};
