import type { MessageInitShape } from "@bufbuild/protobuf";
import { create } from "@bufbuild/protobuf";
import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import type { ServiceImpl } from "@connectrpc/connect";
import { Code, ConnectError } from "@connectrpc/connect";
import { BadRequestSchema } from "../../src/protogen/google/rpc/error_details_pb";
import type { ConsoleService } from "../../src/protogen/querylane/console/v1alpha1/console_pb";
import {
  AppDatabaseStatus_State,
  GetConsoleConfigResponseSchema,
  InstanceManagementMode,
} from "../../src/protogen/querylane/console/v1alpha1/console_pb";
import type {
  DatabaseSchema,
  DatabaseService,
} from "../../src/protogen/querylane/console/v1alpha1/database_pb";
import {
  GetDatabaseQueryInsightsResponseSchema,
  GetDatabaseResponseSchema,
  ListDatabasesResponseSchema,
} from "../../src/protogen/querylane/console/v1alpha1/database_pb";
import type {
  ExtensionSchema,
  ExtensionService,
} from "../../src/protogen/querylane/console/v1alpha1/extension_pb";
import { ListExtensionsResponseSchema } from "../../src/protogen/querylane/console/v1alpha1/extension_pb";
import type {
  ConnectionActivityHealthSchema,
  InstanceSchema,
  InstanceService,
} from "../../src/protogen/querylane/console/v1alpha1/instance_pb";
import {
  CheckInstanceActivityResponseSchema,
  CheckInstanceHealthResponseSchema,
  GetInstanceOverviewResponseSchema,
  GetInstanceResponseSchema,
  HealthCheckStatus,
  Instance_ConnectionState,
  ListInstancesResponseSchema,
  PostgresConfig_SslMode,
  ServerInfo_ReplicationRole,
} from "../../src/protogen/querylane/console/v1alpha1/instance_pb";
import type { MetricsService } from "../../src/protogen/querylane/console/v1alpha1/metrics_pb";
import { QueryMetricsResponseSchema } from "../../src/protogen/querylane/console/v1alpha1/metrics_pb";
import type {
  SchemaSchema,
  SchemaService,
} from "../../src/protogen/querylane/console/v1alpha1/schema_pb";
import { ListSchemasResponseSchema } from "../../src/protogen/querylane/console/v1alpha1/schema_pb";
import type {
  TableSchema,
  TableService,
} from "../../src/protogen/querylane/console/v1alpha1/table_pb";
import {
  ListTableColumnsResponseSchema,
  ListTablesResponseSchema,
  Table_TableType,
} from "../../src/protogen/querylane/console/v1alpha1/table_pb";
import type {
  ViewSchema,
  ViewService,
} from "../../src/protogen/querylane/console/v1alpha1/view_pb";
import {
  ListViewsResponseSchema,
  View_ViewType,
} from "../../src/protogen/querylane/console/v1alpha1/view_pb";
import databaseLocale from "./database-locale.fixture.json" with {
  type: "json",
};

import { adminGrants } from "./permissions.fixture";

const CONSOLE_INSTANCE_ID = "production";
const CONSOLE_DATABASE_ID = "customer-events";
const INSTANCE = `instances/${CONSOLE_INSTANCE_ID}`;
const DATABASE = `${INSTANCE}/databases/${CONSOLE_DATABASE_ID}`;

const CONSOLE_FIXED_NOW = new Date("2026-05-20T12:00:00Z");

type ActivityInit = MessageInitShape<typeof ConnectionActivityHealthSchema>;

type DatabaseInit = MessageInitShape<typeof DatabaseSchema>;

type ExtensionInit = MessageInitShape<typeof ExtensionSchema>;

type InstanceInit = MessageInitShape<typeof InstanceSchema>;

const consoleInstance: InstanceInit = {
  config: {
    database: "postgres",
    host: "analytics-writer.internal.querylane.test",
    port: 5432,
    sslMode: PostgresConfig_SslMode.PREFER,
    username: "postgres",
  },
  connectionState: Instance_ConnectionState.ACTIVE,
  displayName: "Production Analytics Writer",
  labels: { environment: "production", team: "data-platform" },
  name: INSTANCE,
};

const archiveInstance: InstanceInit = {
  ...consoleInstance,
  config: { host: "archive.internal.querylane.test", port: 5432 },
  connectionError: "connection refused",
  connectionState: Instance_ConnectionState.ERROR,
  displayName: "Archive Instance",
  labels: {},
  name: "instances/archive",
};

const database = (displayName: string, fields: DatabaseInit = {}) =>
  ({
    ...databaseLocale,
    displayName,
    name: `${INSTANCE}/databases/${displayName}`,
    owner: "data-platform",
    ...fields,
  }) satisfies DatabaseInit;

const consoleDatabase = database("customer_events", { name: DATABASE });

const connectionActivity = (overrides: ActivityInit = {}) => ({
  activeConnections: 18,
  idleConnections: 54,
  idleInTransactionConnections: 2,
  maxConnections: 100,
  status: HealthCheckStatus.OK,
  summary: "74 connections",
  totalConnections: 74,
  utilizationRatio: 0.74,
  ...overrides,
});

const session = (fields: NonNullable<ActivityInit["sessions"]>[number]) => ({
  databaseName: "logistics",
  username: "app_readwrite",
  ...fields,
});

const busyActivity = connectionActivity({
  activeConnections: 41,
  byApplication: [
    {
      activeConnections: 20,
      applicationName: "api-gateway",
      idleConnections: 14,
      idleInTransactionConnections: 0,
      totalConnections: 34,
    },
    {
      activeConnections: 8,
      applicationName: "worker-pool",
      idleConnections: 20,
      idleInTransactionConnections: 5,
      totalConnections: 33,
    },
    {
      activeConnections: 3,
      applicationName: "metabase",
      idleConnections: 11,
      idleInTransactionConnections: 0,
      totalConnections: 14,
    },
  ],
  idleConnections: 118,
  idleInTransactionConnections: 9,
  longestTransactionSeconds: 252n,
  longRunningTransactionConnections: 1,
  maxConnections: 250,
  sessions: [
    session({
      applicationName: "worker-pool",
      backendAgeSeconds: 7200n,
      clientAddress: "10.2.0.7",
      clientPort: 51_234,
      durationSeconds: 252n,
      pid: 4211,
      query:
        "UPDATE shipping.shipments SET status = 'in_transit', updated_at = now() WHERE id = $1",
      queryAgeSeconds: 180n,
      state: "idle in transaction",
      transactionAgeSeconds: 252n,
    }),
    session({
      applicationName: "api-gateway",
      backendAgeSeconds: 3600n,
      blockedByPid: 4211,
      clientAddress: "10.2.0.8",
      clientPort: 55_432,
      durationSeconds: 38n,
      pid: 4302,
      query: "UPDATE shipping.shipments SET eta = $1 WHERE id = $2",
      queryAgeSeconds: 38n,
      state: "active",
      transactionAgeSeconds: 38n,
      waitEvent: "transactionid",
      waitEventType: "Lock",
    }),
    session({
      applicationName: "api-gateway",
      backendAgeSeconds: 1800n,
      blockedByPid: 4211,
      clientAddress: "10.2.0.9",
      clientPort: 50_711,
      durationSeconds: 21n,
      pid: 4318,
      query: "SELECT * FROM shipping.shipments WHERE id = $1 FOR UPDATE",
      queryAgeSeconds: 21n,
      state: "active",
      transactionAgeSeconds: 21n,
      waitEvent: "tuple",
      waitEventType: "Lock",
    }),
    session({
      applicationName: "api-gateway",
      backendAgeSeconds: 60n,
      clientAddress: "10.2.0.10",
      clientPort: 49_882,
      durationSeconds: 0n,
      pid: 3987,
      query:
        "SELECT s.*, c.name FROM shipping.shipments s JOIN shipping.carriers c ON c.id = s.carrier_id WHERE s.status = ANY($1)",
      queryAgeSeconds: 0n,
      state: "active",
    }),
    session({
      applicationName: "metabase",
      backendAgeSeconds: 5400n,
      clientAddress: "10.3.1.4",
      clientPort: 60_125,
      databaseName: "billing",
      durationSeconds: 2n,
      pid: 4402,
      query:
        "SELECT date_trunc('week', issued_at) AS wk, sum(amount) FROM billing.invoices GROUP BY 1 ORDER BY 1",
      queryAgeSeconds: 2n,
      state: "active",
      transactionAgeSeconds: 2n,
      username: "analytics_reader",
    }),
  ],
  status: HealthCheckStatus.WARNING,
  summary: "171 connections",
  totalConnections: 171,
  utilizationRatio: 0.684,
  waitingForLockConnections: 3,
});

const extension = (
  displayName: string,
  fields: { comment: string; defaultVersion: string; installedVersion?: string }
) => ({
  ...fields,
  displayName,
  installed: fields.installedVersion !== undefined,
  name: `${DATABASE}/extensions/${displayName}`,
  schema: fields.installedVersion === undefined ? "" : "public",
});

const designExtensions: ExtensionInit[] = [
  extension("pg_stat_statements", {
    comment: "Track planning and execution statistics of all SQL statements",
    defaultVersion: "1.10",
    installedVersion: "1.10",
  }),
  extension("pgcrypto", {
    comment:
      "Cryptographic functions — hashing, HMAC, symmetric and public-key encryption",
    defaultVersion: "1.3",
    installedVersion: "1.3",
  }),
  extension("uuid-ossp", {
    comment: "Generate universally unique identifiers (v1, v3, v4, v5)",
    defaultVersion: "1.1",
    installedVersion: "1.1",
  }),
  extension("pg_trgm", {
    comment:
      "Trigram matching — fuzzy text search and fast LIKE/ILIKE indexing",
    defaultVersion: "1.6",
    installedVersion: "1.6",
  }),
  extension("pgvector", {
    comment:
      "Vector similarity search — embeddings storage with HNSW and IVFFlat indexes",
    defaultVersion: "0.8.0",
    installedVersion: "v0.8.0",
  }),
  extension("postgis", {
    comment:
      "Geospatial types, indexes, and functions — points, polygons, distances, projections",
    defaultVersion: "3.4.2",
    installedVersion: "v3.4.2",
  }),
  extension("timescaledb", {
    comment:
      "Hypertables — automatic time partitioning, compression, and continuous aggregates",
    defaultVersion: "2.17",
  }),
];

interface CatalogFixture {
  schemas: MessageInitShape<typeof SchemaSchema>[];

  tables: Record<string, MessageInitShape<typeof TableSchema>[]>;

  views: Record<string, MessageInitShape<typeof ViewSchema>[]>;
}

const catalogSchema = (schemaId: string) => ({
  displayName: schemaId,
  name: `${DATABASE}/schemas/${schemaId}`,
  owner: "data-platform",
});

const catalogTable = (
  schemaId: string,
  displayName: string,
  { rowCount, sizeBytes }: { rowCount: bigint; sizeBytes: bigint }
) => ({
  displayName,
  name: `${DATABASE}/schemas/${schemaId}/tables/${displayName}`,
  owner: "data-platform",
  rowCount,
  sizeBytes,
  tableType: Table_TableType.BASE_TABLE,
});

const consoleCatalog: CatalogFixture = {
  schemas: ["analytics", "public"].map((value) => catalogSchema(value)),
  tables: {
    public: [
      catalogTable("public", "events", {
        rowCount: 1_280_000n,
        sizeBytes: 5_368_709_120n,
      }),
    ],
  },
  views: {
    analytics: [
      {
        displayName: "daily_rollup",
        isPopulated: true,
        name: `${DATABASE}/schemas/analytics/views/daily_rollup`,
        owner: "data-platform",
        rowCount: 4200n,
        sizeBytes: 268_435_456n,
        viewType: View_ViewType.MATERIALIZED,
      },
    ],
  },
};

const LONG_INSTANCE_NAME = "Production Analytics Writer With Long Display Name";
const LONG_DATABASE_NAME = "customer_events_with_long_identifier";

const shippingTable = (displayName: string, rowCount: { rowCount: bigint }) =>
  catalogTable("public", displayName, {
    ...rowCount,
    sizeBytes: 1_048_576n,
  });

const longDatabase = { ...consoleDatabase, displayName: LONG_DATABASE_NAME };

const ADMIN_SHELL_FIXTURE = {
  catalog: {
    schemas: [catalogSchema("public")],
    tables: {
      public: [
        shippingTable("carriers", { rowCount: 312n }),
        shippingTable("containers", { rowCount: 88_000n }),
        shippingTable("shipment_event", { rowCount: 18_200_000n }),
        shippingTable("shipments", { rowCount: 2_400_000n }),
      ],
    },
    views: {
      public: [
        {
          displayName: "active_shipments",
          isPopulated: true,
          name: `${DATABASE}/schemas/public/views/active_shipments`,
          owner: "data-platform",
          viewType: View_ViewType.STANDARD,
        },
      ],
    },
  },
  configManaged: true,
  database: longDatabase,
  databases: [longDatabase, database("warehouse")],
  instance: { ...consoleInstance, displayName: LONG_INSTANCE_NAME },
} satisfies Partial<ConsoleResourceFixture>;

interface ConsoleResourceFixture {
  activity: ActivityInit;
  catalog: CatalogFixture;
  configManaged: boolean;
  database: DatabaseInit;
  databases: DatabaseInit[];
  extensions: ExtensionInit[];
  instance: InstanceInit;
  passwordRejection?: string;
  queryStatsAvailable?: boolean;
}

const consoleResourceFixture = (
  overrides: Partial<ConsoleResourceFixture> = {}
) => ({
  activity: connectionActivity(),
  catalog: consoleCatalog,
  configManaged: false,
  database: consoleDatabase,
  databases: [
    consoleDatabase,
    database("orders"),
    database("postgres", {
      collation: "C",
      isSystemDatabase: true,
      owner: "postgres",
    }),
  ],
  extensions: [
    extension("pg_stat_statements", {
      comment: "",
      defaultVersion: "1.10",
      installedVersion: "1.10",
    }),
  ],
  instance: consoleInstance,
  ...overrides,
});

const leafId = (resourceName: string) => resourceName.split("/").at(-1) ?? "";

const consoleResourceServices = (fixture: ConsoleResourceFixture) => {
  const instance: Partial<ServiceImpl<typeof InstanceService>> = {
    checkInstanceActivity: () =>
      create(CheckInstanceActivityResponseSchema, {
        activity: fixture.activity,
      }),
    checkInstanceHealth: () =>
      create(CheckInstanceHealthResponseSchema, {
        health: {
          connectionActivity: connectionActivity(),
          replication: {
            attachedReplicas: 2,
            maxReplicationLagBytes: 86_000_000n,
            role: ServerInfo_ReplicationRole.PRIMARY,
            status: HealthCheckStatus.OK,
            streamingReplicas: 2,
            summary: "primary with 2 attached replicas",
            statisticsVisible: true,
          },
        },
      }),
    getInstance: () =>
      create(GetInstanceResponseSchema, {
        instance: fixture.instance,
        serverInfo: {
          maxConnections: 250,
          replicationRole: ServerInfo_ReplicationRole.PRIMARY,
          versionNum: 170_004,
          versionShort: "17.4",
        },
      }),
    getInstanceOverview: () =>
      create(GetInstanceOverviewResponseSchema, {
        instanceOverview: {
          cache: {
            blocksHit: 987_654n,
            blocksRead: 12_345n,
            hitRatio: 0.988,
          },
          connections: {
            activeConnections: 18,
            idleConnections: 56,
            maxConnections: 250,
            totalConnections: 74,
          },
          storage: { totalSizeBytes: 1_250_000_000_000n },
        },
      }),
    listInstances: () =>
      create(ListInstancesResponseSchema, {
        instances: [fixture.instance, archiveInstance],
      }),
  };

  const { passwordRejection } = fixture;

  if (passwordRejection !== undefined) {
    instance.updateInstance = () => {
      throw new ConnectError(
        passwordRejection,
        Code.InvalidArgument,
        undefined,
        [
          {
            desc: BadRequestSchema,
            value: {
              fieldViolations: [
                {
                  description: passwordRejection,
                  field: "instance.config.password",
                },
              ],
            },
          },
        ]
      );
    };
  }

  const console: Partial<ServiceImpl<typeof ConsoleService>> = {
    getConsoleConfig: () =>
      create(GetConsoleConfigResponseSchema, {
        effectivePermissions: adminGrants,
        databaseStatus: {
          schemaVersion: 1,
          state: AppDatabaseStatus_State.READY,
        },
        instanceManagementMode: fixture.configManaged
          ? InstanceManagementMode.CONFIG
          : InstanceManagementMode.API,
      }),
  };

  const databaseService: Partial<ServiceImpl<typeof DatabaseService>> = {
    getDatabase: () =>
      create(GetDatabaseResponseSchema, { database: fixture.database }),
    getDatabaseQueryInsights: () =>
      create(GetDatabaseQueryInsightsResponseSchema, {
        queryInsights: {
          observedAt: timestampFromDate(CONSOLE_FIXED_NOW),
          queryStatsAvailable: fixture.queryStatsAvailable ?? false,
        },
      }),
    listDatabases: () =>
      create(ListDatabasesResponseSchema, { databases: fixture.databases }),
  };

  return {
    console,
    database: databaseService,
    extension: {
      listExtensions: () =>
        create(ListExtensionsResponseSchema, {
          extensions: fixture.extensions,
        }),
    } satisfies Partial<ServiceImpl<typeof ExtensionService>>,
    instance,
    metrics: {
      queryMetrics: () => create(QueryMetricsResponseSchema),
    } satisfies Partial<ServiceImpl<typeof MetricsService>>,
    schema: {
      listSchemas: () =>
        create(ListSchemasResponseSchema, {
          schemas: fixture.catalog.schemas,
        }),
    } satisfies Partial<ServiceImpl<typeof SchemaService>>,

    table: {
      listTableColumns: () => create(ListTableColumnsResponseSchema),
      listTables: ({ parent }) =>
        create(ListTablesResponseSchema, {
          tables: fixture.catalog.tables[leafId(parent)] ?? [],
        }),
    } satisfies Partial<ServiceImpl<typeof TableService>>,
    view: {
      listViews: ({ parent }) =>
        create(ListViewsResponseSchema, {
          views: fixture.catalog.views[leafId(parent)] ?? [],
        }),
    } satisfies Partial<ServiceImpl<typeof ViewService>>,
  };
};

export type { ConsoleResourceFixture };

export {
  ADMIN_SHELL_FIXTURE,
  busyActivity,
  CONSOLE_DATABASE_ID,
  CONSOLE_FIXED_NOW,
  CONSOLE_INSTANCE_ID,
  consoleResourceFixture,
  consoleResourceServices,
  designExtensions,
  LONG_DATABASE_NAME,
  LONG_INSTANCE_NAME,
};
