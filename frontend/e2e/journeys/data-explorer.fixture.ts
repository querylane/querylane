import type { Page } from "playwright/test";
import {
  mockApiManagedReadyConsole,
  mockDatabaseDetails,
  mockDatabases,
  mockInstanceCatalog,
  mockInstanceDetails,
  mockReadyOnboarding,
  sampleDatabase,
  sampleInstance,
} from "./querylane-rpc.fixture";
import {
  mockRpc,
  mockRpcResponse,
  mockRpcWith,
} from "./rpc-network.test-utils";

const HTTP_NOT_FOUND = 404;

const ORDERS_TABLE_NAME =
  "instances/production/databases/appdb/schemas/public/tables/orders";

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

const publicTables = [
  {
    displayName: "orders",
    name: ORDERS_TABLE_NAME,
    rowCount: "25",
    sizeBytes: "4096",
    tableType: "TABLE_TYPE_BASE_TABLE",
  },
  {
    displayName: "customers",
    name: "instances/production/databases/appdb/schemas/public/tables/customers",
    rowCount: "12",
    sizeBytes: "2048",
    tableType: "TABLE_TYPE_BASE_TABLE",
  },
];

const billingTables = [
  {
    displayName: "invoices",
    name: "instances/production/databases/appdb/schemas/billing/tables/invoices",
    rowCount: "8",
    sizeBytes: "1024",
    tableType: "TABLE_TYPE_BASE_TABLE",
  },
];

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
  {
    columnNames: ["customer_id"],
    constraintName: "orders_customer_id_fkey",
    definition: "FOREIGN KEY (customer_id) REFERENCES customers(id)",
    referencedColumnNames: ["id"],
    referencedTable:
      "instances/production/databases/appdb/schemas/public/tables/customers",
    type: "CONSTRAINT_TYPE_FOREIGN_KEY",
  },
  {
    columnNames: ["email"],
    constraintName: "orders_email_check",
    definition: "CHECK (strpos(email, '@') > 1)",
    isEnforced: false,
    isValidated: false,
    type: "CONSTRAINT_TYPE_CHECK",
  },
  {
    columnNames: ["email"],
    constraintName: "orders_legacy_email_check",
    definition: "CHECK (email <> '') NOT VALID",
    isEnforced: true,
    isValidated: false,
    type: "CONSTRAINT_TYPE_CHECK",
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

const readRowsResponse = ({
  email = "ada@example.com",
  nextPageToken = "page-2",
  pageToken,
  rowCount = "25",
}: {
  email?: string;
  nextPageToken?: string;
  pageToken?: unknown;
  rowCount?: string;
} = {}) => {
  const nextPage = typeof pageToken === "string" && pageToken.length > 0;
  const rowId = nextPage ? "2" : "1";
  const rowEmail = nextPage ? "grace@example.com" : email;

  return {
    nextPageToken,
    resultSet: {
      columns: orderColumns,
      observedAt: "2026-05-20T10:00:00Z",
      paginationStrategy: "PAGINATION_STRATEGY_KEYSET",
      rowCount: { status: "STATUS_AVAILABLE", value: rowCount },
      rowIdentity: { columnNames: ["id"], source: "SOURCE_PRIMARY_KEY" },
      rows: [
        {
          rowKey: `orders/${rowId}`,
          values: [
            { value: { int64Value: rowId } },
            { value: { stringValue: rowEmail } },
            {
              fullSizeBytes: "80",
              fullValueToken: "payload-token-1",
              truncated: true,
              value: { jsonValue: '{"preview":true}' },
            },
          ],
        },
      ],
    },
  };
};

const mockSelectedSchema = async (page: Page) => {
  await mockRpcWith(page, "SchemaService/GetSchema", ({ name }) => ({
    schema: schemaRows.find((row) => row.name === name) ?? schemaRows[0],
  }));
};

const mockSelectedTable = async (page: Page) => {
  await mockRpcResponse(page, "TableService/GetTable", ({ name }) => {
    const table = [...publicTables, ...billingTables].find(
      (row) => row.name === name
    );

    return table
      ? Response.json({ table })
      : Response.json({ code: "not_found" }, { status: HTTP_NOT_FOUND });
  });
};

const mockSelectedView = async (page: Page) => {
  await mockRpcWith(page, "ViewService/GetView", ({ name }) => ({
    view: {
      comment: "Customers with an active subscription",
      displayName:
        typeof name === "string" ? name.split("/").at(-1) : "active_accounts",
      name,
      owner: "analytics_owner",
      viewType: "VIEW_TYPE_STANDARD",
    },
  }));
};

const mockExplorerShell = async (page: Page) => {
  await mockReadyOnboarding(page);

  await mockApiManagedReadyConsole(page);

  await mockInstanceCatalog(page, [sampleInstance]);

  await mockInstanceDetails(page, sampleInstance);

  await mockDatabases(page, [sampleDatabase]);

  await mockDatabaseDetails(page, sampleDatabase);

  await mockRpc(page, "SchemaService/ListSchemas", {
    nextPageToken: "",
    schemas: schemaRows,
  });

  await mockRpc(page, "ViewService/ListViews", {
    nextPageToken: "",
    views: [],
  });

  await mockSelectedSchema(page);

  await mockSelectedView(page);
};

const mockTableCatalog = async (page: Page) => {
  await mockSelectedTable(page);

  await mockRpcWith(page, "TableService/ListTables", ({ parent }) => ({
    nextPageToken: "",
    tables:
      typeof parent === "string" && parent.includes("/schemas/billing")
        ? billingTables
        : publicTables,
  }));

  await mockRpc(page, "TableService/ListTableColumns", {
    columns: orderColumns,
  });

  await mockRpc(page, "TableService/GetTablePartitionMetadata", {
    partitionMetadata: { childPartitions: [] },
  });

  await mockRpc(page, "TableService/ListTableIndexes", {
    indexes: orderIndexes,
  });

  await mockRpc(page, "TableService/ListTableConstraints", {
    constraints: orderConstraints,
  });

  await mockRpc(page, "TableService/ListTablePolicies", {
    policies: orderPolicies,
  });

  await mockRpc(page, "TableService/ListTableTriggers", {
    triggers: orderTriggers,
  });
};

const mockDefaultReadRows = async (page: Page) => {
  await mockRpc(page, "TableDataService/ReadRows", {
    nextPageToken: "page-2",
    resultSet: {
      ...readRowsResponse().resultSet,
      rows: [
        ...readRowsResponse().resultSet.rows,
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
  });
};

const mockPaginatedReadRows = async (page: Page) => {
  const reads: Record<string, unknown>[] = [];

  await mockRpcWith(page, "TableDataService/ReadRows", (request) => {
    reads.push(request);

    const { pageToken } = request;

    return readRowsResponse({
      nextPageToken:
        typeof pageToken === "string" && pageToken.length > 0 ? "" : "page-2",
      pageToken,
    });
  });

  return reads;
};

const serveBinaryPreviews = async (page: Page, fullValueToken = "") => {
  const binary = {
    dataType: "DATA_TYPE_BINARY",
    rawType: "bytea",
    mayTruncate: true,
  };

  const columns = [
    orderColumns[0],
    { ...binary, columnName: "invoice" },
    { ...binary, columnName: "empty_file" },
  ];

  await mockRpc(page, "TableService/ListTableColumns", { columns });

  await mockRpc(page, "TableDataService/ReadRows", {
    resultSet: {
      columns,
      rowIdentity: { columnNames: ["id"], source: "SOURCE_PRIMARY_KEY" },
      rows: [
        {
          rowKey: "orders/1",
          values: [
            { value: { int64Value: "1" } },
            {
              fullSizeBytes: "20971520",
              fullValueToken,
              truncated: true,
              value: { bytesValue: "" },
            },
            { value: { bytesValue: "" } },
          ],
        },
      ],
    },
  });
};

const mockDataExplorerApp = async (page: Page) => {
  await mockExplorerShell(page);

  await mockTableCatalog(page);

  await mockDefaultReadRows(page);
};

export {
  mockDataExplorerApp,
  mockDefaultReadRows,
  mockExplorerShell,
  mockPaginatedReadRows,
  mockTableCatalog,
  serveBinaryPreviews,
};
