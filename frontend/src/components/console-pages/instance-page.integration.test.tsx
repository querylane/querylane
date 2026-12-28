import { create as createProto } from "@bufbuild/protobuf";
import { anyPack, timestampFromMs } from "@bufbuild/protobuf/wkt";
import { Code, ConnectError } from "@connectrpc/connect";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  rs,
  test,
} from "@rstest/core";
import * as reactQueryActual from "@tanstack/react-query" with {
  rstest: "importActual",
};
import {
  act,
  cleanup,
  fireEvent,
  render as renderReact,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "@ui-sdk/react/toast";
import type { ReactNode } from "react";
import { BackendInstancePage } from "@/components/console-pages/instance-page";
import { Toaster } from "@/components/ui/toast";
import type {
  PostgresDatabase,
  PostgresInstance,
} from "@/lib/db-resource-mappers";
import {
  BadRequestSchema,
  ErrorInfoSchema,
} from "@/protogen/google/rpc/error_details_pb";
import { StatusSchema } from "@/protogen/google/rpc/status_pb";
import type { ListExtensionsResponse } from "@/protogen/querylane/console/v1alpha1/extension_pb";
import {
  ApplicationConnectionsSchema,
  AutovacuumHealthSchema,
  type CheckInstanceHealthResponse,
  CheckInstanceHealthResponseSchema,
  ConnectionActivityHealthSchema,
  ConnectionActivitySessionSchema,
  type GetInstanceOverviewResponse,
  type GetInstanceResponse,
  GetInstanceResponseSchema,
  HealthCheckStatus,
  Instance_CredentialState,
  InstanceHealthSchema,
  InstanceSchema,
  LockStatisticsSchema,
  LockTypeStatisticsSchema,
  PgStatStatementsHealthSchema,
  PostgresConfig_SslMode,
  PostgresConfig_SslNegotiation,
  PostgresConfigSchema,
  ReplicationHealthSchema,
  ServerInfo_ReplicationRole,
  ServerInfoSchema,
  StatsAccessHealthSchema,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { ObservationAvailability } from "@/protogen/querylane/console/v1alpha1/observation_pb";

interface InstanceUpdateInput {
  instance: {
    config: {
      database: string;
      host: string;
      password: string;
      port: number;
      sslMode: number;
      sslNegotiation: number;
      username: string;
    };
    displayName: string;
    labels: Record<string, string>;
    name: string;
  };
  updateMask: { paths: string[] };
}

const BLOCKED_ACTIVITY_TABLE_ROW_NAME = /4302/u;
const LOCK_WAIT_HINT_PATTERN = /held by another session/u;
const REPLICATION_WARNING_ROW_NAME = /Warning: Replication/u;
const DATABASE_NAME_HEADER = /Name/u;
const PAGE_ONE_LABEL = /Page 1 of/u;

const state = rs.hoisted(
  (): {
    activityQueryOptions: Record<string, unknown> | undefined;
    databases: PostgresDatabase[];
    databasesPending: boolean;
    deleteInstance: ReturnType<typeof rs.fn>;
    extensionData: ListExtensionsResponse | undefined;
    extensionInput:
      | { filter?: string; orderBy?: string; pageSize?: number; parent: string }
      | undefined;
    healthData: CheckInstanceHealthResponse | undefined;
    healthQueryOptions: Record<string, unknown> | undefined;
    instanceCatalogError: unknown;
    instanceCatalogHasData: boolean;
    instanceCatalogHasResolved: boolean;
    instanceCatalogIsPending: boolean;
    instanceData: GetInstanceResponse | undefined;
    instanceQueryError: unknown;
    instances: PostgresInstance[];
    navigate: ReturnType<typeof rs.fn>;
    navigateToDatabase: ReturnType<typeof rs.fn>;
    overviewData: GetInstanceOverviewResponse | undefined;
    queryClient: {
      getQueryState: ReturnType<typeof rs.fn>;
      query: ReturnType<typeof rs.fn>;
      tag: string;
    };
    refetchExtensions: ReturnType<typeof rs.fn>;
    refetchInstance: ReturnType<typeof rs.fn>;
    retryInstanceCatalog: ReturnType<typeof rs.fn>;
    selectedInstanceStatus: "connected" | "disconnected" | "error";
    transport: { tag: string };
    updateInstance: ReturnType<
      typeof rs.fn<(input: InstanceUpdateInput) => Promise<void>>
    >;
  } => ({
    activityQueryOptions: undefined as Record<string, unknown> | undefined,
    databases: [] as PostgresDatabase[],
    databasesPending: false,
    deleteInstance: rs.fn(() => Promise.resolve(undefined)),
    extensionData: undefined as ListExtensionsResponse | undefined,
    extensionInput: undefined as
      | { filter?: string; orderBy?: string; pageSize?: number; parent: string }
      | undefined,
    healthData: undefined as CheckInstanceHealthResponse | undefined,
    healthQueryOptions: undefined as Record<string, unknown> | undefined,
    instanceCatalogError: null as unknown,
    instanceCatalogHasData: true,
    instanceCatalogHasResolved: true,
    instanceCatalogIsPending: false,
    instanceData: undefined as GetInstanceResponse | undefined,
    instanceQueryError: null as unknown,
    instances: [] as PostgresInstance[],
    navigate: rs.fn((_options: Record<string, unknown>) =>
      Promise.resolve(undefined)
    ),
    navigateToDatabase: rs.fn(),
    overviewData: undefined as GetInstanceOverviewResponse | undefined,
    queryClient: {
      getQueryState: rs.fn(() => undefined),
      query: rs.fn(() => Promise.resolve(undefined)),
      tag: "query-client",
    },
    refetchExtensions: rs.fn(() => Promise.resolve({})),
    refetchInstance: rs.fn(() => Promise.resolve({})),
    retryInstanceCatalog: rs.fn(() => Promise.resolve(undefined)),
    selectedInstanceStatus: "disconnected" as
      | "connected"
      | "disconnected"
      | "error",
    transport: { tag: "transport" },
    updateInstance: rs.fn((_input: InstanceUpdateInput) =>
      Promise.resolve(undefined)
    ),
  })
);

function MockLink({ children }: { children: ReactNode }) {
  return <a href="/">{children}</a>;
}

// Agent draft review mounts behind an error boundary by default.
function MockCatchBoundary({ children }: { children: ReactNode }) {
  return children;
}

const testLocation = rs.hoisted(() => ({
  hash: "",
  href: "/",
  pathname: "/",
  search: {},
  searchStr: "",
  state: {},
}));

rs.mock("@tanstack/react-router", () => ({
  CatchBoundary: MockCatchBoundary,
  Link: MockLink,
  useLocation: (options?: {
    select?: (location: typeof testLocation) => unknown;
  }) => (options?.select ? options.select(testLocation) : testLocation),
  useNavigate: () => state.navigate,
  useRouter: () => ({
    history: { subscribe: () => () => undefined },
    state: { location: testLocation },
  }),
  useSearch: ({
    select,
  }: {
    select: (search: Record<string, unknown>) => unknown;
  }) => select({}),
}));

rs.mock("@connectrpc/connect-query", () => ({
  useTransport: () => state.transport,
}));

rs.mock("@tanstack/react-query", () => ({
  ...reactQueryActual,
  useQueryClient: () => state.queryClient,
}));

rs.mock("@/hooks/api/console", () => ({
  usePermissions: () => ({
    can: () => true,
    isLoaded: true,
    publicDemo: false,
    unavailableReason: () => undefined,
  }),
  useIsConfigManagedInstances: () => false,
}));

rs.mock("@/hooks/api/database", () => ({
  selectedDatabaseQueryOptions: () => ({
    queryKey: ["integration", "selected-database"],
  }),
}));

rs.mock("@/hooks/api/extension", () => ({
  extensionsForDatabaseQueryInput: (input: {
    databaseId: string;
    instanceId: string;
  }) => ({
    orderBy: "installed desc",
    pageSize: 50,
    parent: `instances/${input.instanceId}/databases/${input.databaseId}`,
  }),
  useListAllExtensionsQuery: (input: {
    filter?: string;
    orderBy?: string;
    pageSize?: number;
    parent: string;
  }) => {
    state.extensionInput = input;
    return {
      data: state.extensionData,
      error: null,
      isPending: false,
      refetch: state.refetchExtensions,
    };
  },
}));

rs.mock("@/hooks/api/metrics", () => ({
  quantizedMetricsAnchor: () => 0,
  useInstanceMetricsQuery: () => ({
    data: undefined,
    error: null,
    isFetching: false,
    isPending: true,
    refetch: rs.fn(() => Promise.resolve({})),
  }),
  useInstancePreviousMetricsQuery: () => ({
    data: undefined,
    error: null,
    isFetching: false,
    isPending: true,
    refetch: rs.fn(() => Promise.resolve({})),
  }),
}));

rs.mock("@/hooks/api/instance", () => ({
  useCheckInstanceActivityQuery: (
    _input: unknown,
    options: Record<string, unknown>
  ) => {
    state.activityQueryOptions = options;
    return {
      data: state.healthData
        ? {
            activity: state.healthData.health?.connectionActivity,
            lockStatistics: state.healthData.health?.lockStatistics,
            partialErrors: state.healthData.partialErrors,
          }
        : undefined,
      error: null,
      isFetching: false,
      isPending: state.healthData === undefined,
      refetch: rs.fn(() => Promise.resolve({})),
    };
  },
  useCheckInstanceHealthQuery: (
    _input: unknown,
    options: Record<string, unknown>
  ) => {
    state.healthQueryOptions = options;
    return {
      data: state.healthData,
      error: null,
      isFetching: false,
      isPending: state.healthData === undefined,
      refetch: rs.fn(() => Promise.resolve({})),
    };
  },
  useDeleteInstanceMutation: () => ({
    isPending: false,
    mutateAsync: state.deleteInstance,
  }),
  useGetInstanceOverviewQuery: () => ({
    data: state.overviewData,
    error: null,
    isFetching: false,
    isPending: false,
    refetch: rs.fn(() => Promise.resolve({})),
  }),
  useGetInstanceQuery: () => ({
    data: state.instanceData,
    dataUpdatedAt: 0,
    error: state.instanceQueryError,
    isFetching: false,
    isPending: false,
    refetch: state.refetchInstance,
  }),
  useUpdateInstanceMutation: () => ({
    isPending: false,
    mutateAsync: state.updateInstance,
  }),
}));

rs.mock("@/lib/db-context-state", () => ({
  useDb: () => ({
    databases: state.databases,
    instances: state.instances,
    navigateToDatabase: state.navigateToDatabase,
    queryStates: {
      databases: {
        error: null,
        hasData: true,
        hasResolved: !state.databasesPending,
        isFetching: state.databasesPending,
        isPending: state.databasesPending,
        isSuppressed: false,
        status: "success",
        suppressedReason: null,
      },
      instances: {
        error: state.instanceCatalogError,
        hasData: state.instanceCatalogHasData,
        hasResolved: state.instanceCatalogHasResolved,
        isFetching: false,
        isPending: state.instanceCatalogIsPending,
        isSuppressed: false,
        status: "success",
        suppressedReason: null,
      },
    },
    retryInstanceCatalog: state.retryInstanceCatalog,
    selectedInstance: postgresInstanceFixture(state.selectedInstanceStatus),
  }),
}));

function postgresInstanceFixture(
  status: PostgresInstance["status"] = "disconnected"
): PostgresInstance {
  return {
    connectionError: "",
    credentialsUnreadable: false,
    host: "db.internal",
    id: "prod",
    name: "Production",
    port: 5432,
    resourceName: "instances/prod",
    status,
  };
}

function instanceResponse({
  connectionError = "",
  credentialError = "",
  credentialState = Instance_CredentialState.UNSPECIFIED,
}: {
  connectionError?: string;
  credentialError?: string;
  credentialState?: Instance_CredentialState;
} = {}) {
  return createProto(GetInstanceResponseSchema, {
    instance: createProto(InstanceSchema, {
      config: createProto(PostgresConfigSchema, {
        database: "postgres",
        host: "db.internal",
        password: "",
        port: 5432,
        sslMode: PostgresConfig_SslMode.PREFER,
        username: "postgres",
      }),
      connectionError,
      credentialError,
      credentialState,
      displayName: "Production",
      labels: {},
      name: "instances/prod",
    }),
  });
}

function connectedInstanceResponse({
  includeServerInfo = true,
  replicationRole = ServerInfo_ReplicationRole.PRIMARY,
  sslMode = PostgresConfig_SslMode.PREFER,
}: {
  includeServerInfo?: boolean;
  replicationRole?: ServerInfo_ReplicationRole;
  sslMode?: PostgresConfig_SslMode;
} = {}) {
  return createProto(GetInstanceResponseSchema, {
    instance: createProto(InstanceSchema, {
      config: createProto(PostgresConfigSchema, {
        database: "postgres",
        host: "db.internal",
        password: "",
        port: 5432,
        sslMode,
        sslNegotiation: PostgresConfig_SslNegotiation.POSTGRES,
        username: "postgres",
      }),
      displayName: "Production",
      labels: {},
      name: "instances/prod",
    }),
    ...(includeServerInfo
      ? {
          serverInfo: createProto(ServerInfoSchema, {
            maxConnections: 100,
            replicationRole,
            startedAt: timestampFromMs(Date.now() - 90 * 60 * 1000),
            version:
              "PostgreSQL 17.9 on aarch64-unknown-linux-musl, compiled by gcc, 64-bit",
            versionShort: "17.9",
          }),
        }
      : {}),
  });
}

function instanceHealthResponse({
  includeAutovacuum = true,
  replicationRole = ServerInfo_ReplicationRole.PRIMARY,
  walReceiverActive = false,
}: {
  includeAutovacuum?: boolean;
  replicationRole?: ServerInfo_ReplicationRole;
  walReceiverActive?: boolean;
} = {}) {
  return createProto(CheckInstanceHealthResponseSchema, {
    health: createProto(InstanceHealthSchema, {
      ...(includeAutovacuum
        ? {
            autovacuum: createProto(AutovacuumHealthSchema, {
              maxWorkers: 3,
              runningWorkers: 1,
              status: HealthCheckStatus.OK,
              summary: "1 of 3 workers · last ran 18m ago",
            }),
          }
        : {}),
      connectionActivity: createProto(ConnectionActivityHealthSchema, {
        activeConnections: 3,
        idleConnections: 39,
        maxConnections: 100,
        status: HealthCheckStatus.OK,
        totalConnections: 42,
        utilizationRatio: 0.42,
        waitingForLockConnections: 0,
      }),
      pgStatStatements: createProto(PgStatStatementsHealthSchema, {
        extensionInstalled: true,
        sharedPreloadConfigured: false,
        status: HealthCheckStatus.WARNING,
        summary: "Not loaded (needs shared_preload_libraries)",
      }),
      replication: createProto(ReplicationHealthSchema, {
        attachedReplicas: 1,
        maxReplicationLagBytes: 86_000_000n,
        replayLagSeconds: 0n,
        role: replicationRole,
        statisticsVisible: true,
        status: HealthCheckStatus.OK,
        streamingReplicas: 1,
        summary:
          replicationRole === ServerInfo_ReplicationRole.PRIMARY
            ? "Primary · 1 replica streaming"
            : "Replica · WAL receiver active",
        synchronousReplicas: 0,
        walReceiverActive,
      }),
      statsAccess: createProto(StatsAccessHealthSchema, {
        currentUser: "postgres",
        status: HealthCheckStatus.OK,
        summary: "superuser · full visibility",
        superuser: true,
      }),
    }),
  });
}

function activityHealthResponse() {
  return createProto(CheckInstanceHealthResponseSchema, {
    health: createProto(InstanceHealthSchema, {
      connectionActivity: createProto(ConnectionActivityHealthSchema, {
        activeConnections: 3,
        byApplication: [
          createProto(ApplicationConnectionsSchema, {
            activeConnections: 2,
            applicationName: "api-gateway",
            idleConnections: 1,
            idleInTransactionConnections: 1,
            totalConnections: 4,
          }),
          createProto(ApplicationConnectionsSchema, {
            activeConnections: 1,
            applicationName: "metabase",
            totalConnections: 1,
          }),
        ],
        idleConnections: 39,
        idleInTransactionConnections: 1,
        longestTransactionSeconds: 252n,
        longRunningTransactionConnections: 1,
        maxConnections: 100,
        sessions: [
          createProto(ConnectionActivitySessionSchema, {
            applicationName: "worker-pool",
            backendAgeSeconds: 7200n,
            clientAddress: "10.2.0.7",
            clientPort: 51_234,
            databaseName: "logistics",
            durationSeconds: 252n,
            pid: 4211,
            query:
              "UPDATE shipping.shipments SET status = 'in_transit', updated_at = now() WHERE id = $1",
            queryAgeSeconds: 180n,
            state: "idle in transaction",
            transactionAgeSeconds: 252n,
            username: "app_readwrite",
          }),
          createProto(ConnectionActivitySessionSchema, {
            applicationName: "api-gateway",
            backendAgeSeconds: 3600n,
            blockedByPid: 4211,
            clientAddress: "10.2.0.8",
            clientPort: 55_432,
            databaseName: "logistics",
            durationSeconds: 38n,
            pid: 4302,
            query: "UPDATE shipping.shipments SET eta = $1 WHERE id = $2",
            queryAgeSeconds: 38n,
            state: "active",
            transactionAgeSeconds: 38n,
            username: "app_readwrite",
            waitEvent: "transactionid",
            waitEventType: "Lock",
          }),
        ],
        status: HealthCheckStatus.WARNING,
        totalConnections: 44,
        utilizationRatio: 0.44,
        waitingForLockConnections: 1,
      }),
    }),
  });
}

function paginatedActivityHealthResponse() {
  const response = activityHealthResponse();
  const activity = response.health?.connectionActivity;
  if (!activity) {
    throw new Error("Expected activity health fixture.");
  }

  activity.sessions.push(
    ...Array.from({ length: 10 }, (_, index) =>
      createProto(ConnectionActivitySessionSchema, {
        applicationName: "batch-worker",
        databaseName: "logistics",
        durationSeconds: BigInt(index + 1),
        pid: 5000 + index,
        query: `SELECT ${index}`,
        state: "active",
        username: "app_readwrite",
      })
    )
  );

  return response;
}

beforeEach(() => {
  state.activityQueryOptions = undefined;
  state.databases = [];
  state.databasesPending = false;
  state.deleteInstance.mockReset();
  state.deleteInstance.mockResolvedValue(undefined);
  state.extensionData = undefined;
  state.extensionInput = undefined;
  state.healthData = undefined;
  state.healthQueryOptions = undefined;
  state.instanceCatalogError = null;
  state.instanceCatalogHasData = true;
  state.instanceCatalogHasResolved = true;
  state.instanceCatalogIsPending = false;
  state.instanceData = instanceResponse();
  state.instanceQueryError = null;
  state.instances = [postgresInstanceFixture()];
  state.navigate.mockClear();
  state.navigateToDatabase.mockClear();
  state.overviewData = undefined;
  state.queryClient.getQueryState.mockReset();
  state.queryClient.getQueryState.mockReturnValue(undefined);
  state.queryClient.query.mockReset();
  state.queryClient.query.mockResolvedValue(undefined);
  state.refetchExtensions.mockReset();
  state.refetchExtensions.mockResolvedValue({});
  state.refetchInstance.mockReset();
  state.refetchInstance.mockImplementation(() => {
    state.instanceData = instanceResponse();
    return Promise.resolve({});
  });
  state.retryInstanceCatalog.mockReset();
  state.retryInstanceCatalog.mockResolvedValue(undefined);
  state.selectedInstanceStatus = "disconnected";
  state.updateInstance.mockReset();
  state.updateInstance.mockResolvedValue(undefined);
});

afterEach(() => {
  toast.dismiss();
  cleanup();
});

function render(ui: ReactNode) {
  return renderReact(
    <>
      {ui}
      <Toaster />
    </>
  );
}

async function renderInstanceConfiguration() {
  const result = render(
    <BackendInstancePage
      instanceId="prod"
      searchRoute="/instances/$instanceId"
      section="configuration"
    />
  );
  // Wait for the actual split point instead of racing a cold module load.
  await act(async () => {
    await import("./instance-configuration-section");
  });
  expect(screen.getByRole("button", { name: "Save changes" })).toBeTruthy();
  return result;
}

function renderInstanceOverview() {
  return render(
    <BackendInstancePage
      instanceId="prod"
      searchRoute="/instances/$instanceId"
      section="overview"
    />
  );
}

function renderInstanceActivity() {
  return render(
    <BackendInstancePage
      instanceId="prod"
      searchRoute="/instances/$instanceId"
      section="activity"
    />
  );
}

function metaDatabaseUnavailableError() {
  const error = new ConnectError(
    "meta database is unavailable",
    Code.Unavailable
  );
  error.details = [
    {
      debug: {
        domain: "console.querylane.dev",
        reason: "ERROR_REASON_APP_DATABASE_UNAVAILABLE",
      },
      type: "google.rpc.ErrorInfo",
      value: new Uint8Array([1]),
    },
  ];
  return error;
}

function setFieldValue(label: string, value: string) {
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
}

describe("backend instance configuration save", () => {
  test("sends edited labels with the labels update mask", async () => {
    const user = userEvent.setup();
    await renderInstanceConfiguration();

    await user.click(screen.getByRole("button", { name: "Add label" }));
    setFieldValue("Label key 1", "region");
    setFieldValue("Label value 1", "eu");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(state.updateInstance).toHaveBeenCalledTimes(1);
    });
    const input = state.updateInstance.mock.calls[0]?.[0];
    expect(input?.instance.labels).toEqual({ region: "eu" });
    expect(input?.updateMask.paths).toEqual(["labels"]);
  });

  test("trims text fields before building the update payload", async () => {
    const user = userEvent.setup();
    await renderInstanceConfiguration();

    setFieldValue("Display name", "  Production Writer  ");
    setFieldValue("Host", " writer.internal ");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(state.updateInstance).toHaveBeenCalledTimes(1);
    });
    const input = state.updateInstance.mock.calls[0]?.[0];
    expect(input?.instance.displayName).toBe("Production Writer");
    expect(input?.instance.config.host).toBe("writer.internal");
    expect(input?.updateMask.paths).toEqual(["display_name", "config.host"]);
  });

  test("maps server field violations from connection validation onto fields", async () => {
    const user = userEvent.setup();
    const passwordViolation =
      "PostgreSQL rejected these credentials. Check the username and password.";
    state.updateInstance.mockRejectedValue(
      new ConnectError(
        "authentication failed",
        Code.Unauthenticated,
        undefined,
        [
          {
            desc: BadRequestSchema,
            value: createProto(BadRequestSchema, {
              fieldViolations: [
                {
                  description: passwordViolation,
                  field: "instance.config.password",
                },
              ],
            }),
          },
        ]
      )
    );
    await renderInstanceConfiguration();

    setFieldValue("Password", "wrong-password");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(screen.getByText(passwordViolation)).toBeTruthy();
    });
    expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBe(
      "true"
    );
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText("Password"));
    });
    expect(screen.queryByText("authentication failed")).toBeNull();
  });
  test("validates a password that was edited and then cleared", async () => {
    const user = userEvent.setup();
    await renderInstanceConfiguration();

    const password = screen.getByLabelText("Password");
    setFieldValue("Password", "temporary");
    await user.clear(password);
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(state.updateInstance).not.toHaveBeenCalled();
    expect(await screen.findByText("Password is required.")).toBeTruthy();
    expect(password.getAttribute("aria-invalid")).toBe("true");
  });
});

describe("backend instance danger zone", () => {
  test("opens registration after deleting the only unreadable instance", async () => {
    const user = userEvent.setup();
    state.instanceData = instanceResponse({
      credentialState: Instance_CredentialState.UNREADABLE,
    });
    await renderInstanceConfiguration();

    await user.click(screen.getByRole("button", { name: "Delete instance" }));
    await user.type(
      screen.getByRole("textbox", {
        name: "Type instances/prod to confirm",
      }),
      "instances/prod"
    );
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Delete instance",
      })
    );

    await waitFor(() => {
      expect(state.deleteInstance).toHaveBeenCalledWith({
        name: "instances/prod",
      });
    });
    expect(state.navigate).toHaveBeenCalledWith({
      replace: true,
      to: "/new-instance",
    });
  });
});

describe("backend instance activity interactions", () => {
  test("wires live cumulative lock statistics independently of session rows", () => {
    state.selectedInstanceStatus = "connected";
    state.instances = [postgresInstanceFixture("connected")];
    state.instanceData = connectedInstanceResponse();
    state.healthData = createProto(CheckInstanceHealthResponseSchema, {
      health: createProto(InstanceHealthSchema, {
        lockStatistics: createProto(LockStatisticsSchema, {
          availability: ObservationAvailability.AVAILABLE,
          byType: [
            createProto(LockTypeStatisticsSchema, {
              lockType: "relation",
              waits: 0n,
              waitTimeMs: 0,
              fastpathExceeded: 0n,
            }),
          ],
        }),
      }),
    });
    renderInstanceActivity();
    expect(
      screen.getByRole("table", { name: "Cumulative lock statistics by type" })
    ).toBeTruthy();
    expect(screen.getByText("Activity data unavailable")).toBeTruthy();
    expect(screen.getByText("relation")).toBeTruthy();
  });
  async function openBlockedSessionInspector(
    user: ReturnType<typeof userEvent.setup>
  ) {
    const activity = screen.getByRole("region", { name: "Activity" });
    const table = within(activity).getByRole("table");
    await user.click(
      within(table).getByRole("button", {
        name: BLOCKED_ACTIVITY_TABLE_ROW_NAME,
      })
    );
    return await screen.findByRole("dialog", { name: "Session 4302" });
  }

  test("opens the session inspector from a table row", async () => {
    const user = userEvent.setup();
    state.selectedInstanceStatus = "connected";
    state.instances = [postgresInstanceFixture("connected")];
    state.instanceData = connectedInstanceResponse();
    state.healthData = activityHealthResponse();

    renderInstanceActivity();

    expect(screen.queryByRole("button", { name: "Terminate…" })).toBeNull();
    const details = await openBlockedSessionInspector(user);

    // Identity line + timeline replace the old duplicated fact tiles.
    expect(
      within(details).getByText(
        "app_readwrite · api-gateway · logistics · 10.2.0.8:55432"
      )
    ).toBeTruthy();
    expect(within(details).getByText("Timeline")).toBeTruthy();
    expect(within(details).getByText("1h 0m ago")).toBeTruthy();
    expect(within(details).getByText("open for 38s")).toBeTruthy();
    expect(within(details).getByText("running for 38s")).toBeTruthy();
    expect(within(details).getByText("Lock · transactionid")).toBeTruthy();
    expect(within(details).getByText(LOCK_WAIT_HINT_PATTERN)).toBeTruthy();
    expect(within(details).getByText("blocked by · pid 4211")).toBeTruthy();
    expect(
      within(details).queryByRole("button", { name: "Terminate session…" })
    ).toBeNull();
    // The sheet is modal, so the inspector carries its own snapshot refresh.
    expect(
      within(details).getByRole("button", { name: "Refresh session" })
    ).toBeTruthy();

    // Jump from the blocked session to its blocker.
    await user.click(within(details).getByRole("button", { name: "Inspect" }));

    const blockerDetails = await screen.findByRole("dialog", {
      name: "Session 4211",
    });
    expect(
      within(blockerDetails).getByText("This session is blocking 1 session.")
    ).toBeTruthy();
    expect(within(blockerDetails).getByText("waiting · pid 4302")).toBeTruthy();
    expect(within(blockerDetails).getByText("open for 4m 12s")).toBeTruthy();
  });
});

describe("backend instance overview redesign", () => {
  test("shows why server info is unavailable while connected", () => {
    state.selectedInstanceStatus = "connected";
    state.instances = [postgresInstanceFixture("connected")];
    state.instanceData = connectedInstanceResponse({
      includeServerInfo: false,
    });
    state.instanceData.partialErrors = [
      createProto(StatusSchema, {
        details: [
          anyPack(
            ErrorInfoSchema,
            createProto(ErrorInfoSchema, {
              metadata: { metric: "server_info" },
              reason: "METRIC_UNAVAILABLE",
            })
          ),
        ],
        message: "failed to query server info",
      }),
    ];

    renderInstanceOverview();

    const alert = screen
      .getAllByRole("alert")
      .find((element) =>
        within(element).queryByText("Server info unavailable")
      );
    if (!alert) {
      throw new Error("Expected the server info alert");
    }
    expect(within(alert).getByText("Server info unavailable")).toBeTruthy();
    expect(
      within(alert).getByText(
        "Querylane is connected, but couldn’t load live server details: failed to query server info"
      )
    ).toBeTruthy();
  });

  test("keeps replication facts aligned when server info and health roles disagree", async () => {
    const user = userEvent.setup();
    state.selectedInstanceStatus = "connected";
    state.instances = [postgresInstanceFixture("connected")];
    state.instanceData = connectedInstanceResponse({
      replicationRole: ServerInfo_ReplicationRole.PRIMARY,
    });
    state.healthData = instanceHealthResponse({
      replicationRole: ServerInfo_ReplicationRole.REPLICA,
      walReceiverActive: true,
    });

    renderInstanceOverview();

    const health = screen.getByRole("region", { name: "Health checks" });
    const replication = within(health).getByRole("button", {
      name: REPLICATION_WARNING_ROW_NAME,
    });
    expect(
      within(health).getByText(
        "Health check reports Replica. Server info reports Primary."
      )
    ).toBeTruthy();

    await user.click(replication);

    expect(await within(health).findByText("Role")).toBeTruthy();
    expect(within(health).getByText("Primary")).toBeTruthy();
    expect(within(health).getByText("Attached replicas")).toBeTruthy();
    expect(within(health).queryByText("WAL receiver")).toBeNull();
  });
});

describe("backend instance activity", () => {
  test("paginates the session sample and changes page size", async () => {
    const user = userEvent.setup();
    state.selectedInstanceStatus = "connected";
    state.instances = [postgresInstanceFixture("connected")];
    state.instanceData = connectedInstanceResponse();
    state.healthData = paginatedActivityHealthResponse();

    renderInstanceActivity();

    const activity = screen.getByRole("region", { name: "Activity" });
    const table = within(activity).getByRole("table");
    const search = within(activity).getByRole("textbox", {
      name: "Search query, user, app…",
    });
    const nextPage = within(activity).getByRole("button", {
      name: "Next page",
    });
    const previousPage = within(activity).getByRole("button", {
      name: "Previous page",
    });
    const pageSize = within(activity).getByRole("combobox", {
      name: "Rows per page",
    });

    expect(within(activity).getByText("Page 1 of 2")).toBeTruthy();
    expect(within(table).queryByText("5000")).toBeNull();
    expect(nextPage).toHaveProperty("disabled", false);
    expect(previousPage).toHaveProperty("disabled", true);

    await user.click(nextPage);

    expect(within(activity).getByText("Page 2 of 2")).toBeTruthy();
    expect(within(table).getByText("5000")).toBeTruthy();
    expect(within(table).queryByText("4211")).toBeNull();
    expect(previousPage).toHaveProperty("disabled", false);

    await user.click(previousPage);

    expect(within(activity).getByText("Page 1 of 2")).toBeTruthy();
    expect(within(table).getByText("4211")).toBeTruthy();
    expect(previousPage).toHaveProperty("disabled", true);

    await user.click(nextPage);

    await user.type(search, "4211");

    expect(within(activity).getByText("Page 1 of 1")).toBeTruthy();
    expect(within(table).getByText("4211")).toBeTruthy();

    await user.clear(search);

    expect(within(activity).getByText("Page 1 of 2")).toBeTruthy();
    expect(within(table).getByText("4211")).toBeTruthy();

    await user.click(nextPage);
    await user.click(within(activity).getByRole("button", { name: "State" }));
    await user.click(
      await screen.findByRole("menuitemcheckbox", { name: "active" })
    );

    expect(within(activity).getByText("Page 1 of 2")).toBeTruthy();
    expect(within(table).getByText("4302")).toBeTruthy();
    expect(within(activity).getByText("Showing 1–10 of 11")).toBeTruthy();

    await user.click(
      within(activity).getByRole("button", { name: "Clear all" })
    );

    await user.click(pageSize);
    await user.click(await screen.findByRole("option", { name: "25" }));

    expect(within(activity).getByText("Page 1 of 1")).toBeTruthy();
    expect(within(table).getByText("5000")).toBeTruthy();
    expect(nextPage).toHaveProperty("disabled", true);

    await user.click(pageSize);
    await user.click(await screen.findByRole("option", { name: "10" }));

    expect(within(activity).getByText("Page 1 of 2")).toBeTruthy();
    expect(within(table).queryByText("5000")).toBeNull();
    expect(nextPage).toHaveProperty("disabled", false);
  }, 20_000);
});

describe("backend instance activity pagination and states", () => {
  test("shows unavailable placeholders and the activity partial error", () => {
    state.selectedInstanceStatus = "connected";
    state.instances = [postgresInstanceFixture("connected")];
    state.instanceData = connectedInstanceResponse();
    state.healthData = createProto(CheckInstanceHealthResponseSchema, {
      health: createProto(InstanceHealthSchema),
      partialErrors: [
        createProto(StatusSchema, {
          message: "permission denied for pg_stat_activity",
        }),
      ],
    });

    renderInstanceActivity();

    const activity = screen.getByRole("region", { name: "Activity" });
    expect(within(activity).getAllByText("—")).toHaveLength(6);
    expect(
      within(activity).getByText("Activity data unavailable")
    ).toBeTruthy();
    expect(
      within(activity).getByText("permission denied for pg_stat_activity")
    ).toBeTruthy();
  });
});

describe("backend instance health checks", () => {
  test("renders a category from partial_errors as unavailable with its reason", () => {
    state.selectedInstanceStatus = "connected";
    state.instances = [postgresInstanceFixture("connected")];
    state.instanceData = connectedInstanceResponse();
    const healthData = instanceHealthResponse({ includeAutovacuum: false });
    healthData.partialErrors = [
      createProto(StatusSchema, {
        details: [
          anyPack(
            ErrorInfoSchema,
            createProto(ErrorInfoSchema, {
              metadata: { check: "autovacuum" },
              reason: "AUTOVACUUM_CHECK_FAILED",
            })
          ),
        ],
        message: "permission denied for pg_stat_activity",
      }),
    ];
    state.healthData = healthData;

    renderInstanceOverview();

    const health = screen.getByRole("region", { name: "Health checks" });
    expect(
      within(health).getByRole("button", {
        name: "Error: Autovacuum permission denied for pg_stat_activity",
      })
    ).toBeTruthy();
    expect(
      within(health).getByText("permission denied for pg_stat_activity")
    ).toBeTruthy();
  });

  test("explains the failure when the connection errors", () => {
    state.selectedInstanceStatus = "error";
    state.instanceData = instanceResponse({
      connectionError: "connection refused",
    });

    renderInstanceOverview();

    const health = screen.getByRole("region", { name: "Health checks" });

    expect(within(health).getByText("TCP")).toBeTruthy();
    expect(
      within(health).getAllByText("PostgreSQL instance unavailable")
    ).not.toHaveLength(0);
    expect(within(health).getByText("No authenticated session")).toBeTruthy();
  });
});

describe("backend dependency recovery", () => {
  test("keeps cached instance data visible when the meta database stops", async () => {
    const user = userEvent.setup();
    state.selectedInstanceStatus = "connected";
    state.instances = [postgresInstanceFixture("connected")];
    state.instanceData = connectedInstanceResponse();
    state.instanceQueryError = metaDatabaseUnavailableError();
    state.instanceCatalogError = state.instanceQueryError;

    renderInstanceOverview();

    expect(screen.getByRole("heading", { name: "Production" })).toBeTruthy();
    expect(screen.getByText("Meta database unavailable")).toBeTruthy();
    expect(screen.getByText("Status unavailable")).toBeTruthy();
    expect(screen.queryByText("Connected")).toBeNull();
    expect(
      screen.getByText("Showing the last loaded data until refresh succeeds.")
    ).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(state.refetchInstance).toHaveBeenCalledTimes(1);
      expect(state.retryInstanceCatalog).toHaveBeenCalledTimes(1);
    });
  });
});

describe("backend instance database list", () => {
  test("searches and facets databases from the filter rail", async () => {
    const user = userEvent.setup();
    state.selectedInstanceStatus = "connected";
    state.instances = [postgresInstanceFixture("connected")];
    state.databases = [
      {
        characterSet: "UTF8",
        collation: "en_US.UTF-8",
        id: "customer-events",
        isSystemDatabase: false,
        name: "customer_events",
        owner: "data-platform",
        resourceName: "instances/prod/databases/customer-events",
      },
      {
        characterSet: "LATIN1",
        collation: "C",
        id: "analytics-archive",
        isSystemDatabase: false,
        name: "analytics_archive",
        owner: "data-platform",
        resourceName: "instances/prod/databases/analytics-archive",
      },
      {
        characterSet: "UTF8",
        collation: "C",
        id: "postgres",
        isSystemDatabase: true,
        name: "postgres",
        owner: "postgres",
        resourceName: "instances/prod/databases/postgres",
      },
    ];

    renderInstanceOverview();

    const search = screen.getByRole("textbox", {
      name: "Search databases…",
    });
    expect(search).toBeTruthy();
    expect(screen.getByRole("button", { name: "Kind" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Encoding" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Owner" })).toBeTruthy();
    const filterRail = search.parentElement?.parentElement;
    if (!filterRail) {
      throw new Error("Missing database filter rail");
    }
    expect(
      within(filterRail)
        .getAllByRole("button")
        .map((button) => button.textContent)
    ).toEqual(["Kind", "Owner", "Encoding"]);

    await user.type(search, "customer");

    expect(await screen.findByText("customer_events")).toBeTruthy();
    expect(screen.queryByText("analytics_archive")).toBeNull();
    expect(screen.queryByText("postgres")).toBeNull();

    await user.clear(search);
    await user.click(screen.getByRole("button", { name: "Kind" }));
    await user.click(
      await screen.findByRole("menuitemcheckbox", { name: "System" })
    );

    expect(
      await screen.findByRole("button", {
        name: "postgres postgres UTF8 C System",
      })
    ).toBeTruthy();
    expect(screen.queryByText("customer_events")).toBeNull();
    expect(screen.queryByText("analytics_archive")).toBeNull();

    await user.click(
      within(filterRail).getByRole("button", { name: "Clear all" })
    );

    expect(document.activeElement).toBe(search);
    expect(await screen.findByText("customer_events")).toBeTruthy();
    expect(screen.getByText("analytics_archive")).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: "postgres postgres UTF8 C System",
      })
    ).toBeTruthy();
  });

  test("database pending state retains its search toolbar and sortable headers without empty data claims", () => {
    state.selectedInstanceStatus = "connected";
    state.databasesPending = true;
    renderInstanceOverview();
    expect(
      screen.getByRole("textbox", { name: "Search databases…" })
    ).toBeTruthy();
    expect(
      screen.getByRole("columnheader", { name: DATABASE_NAME_HEADER })
    ).toBeTruthy();
    expect(screen.getByText("Loading databases…")).toBeTruthy();
    expect(screen.queryByText("No databases available.")).toBeNull();
    expect(screen.queryByText(PAGE_ONE_LABEL)).toBeNull();
  });
});
