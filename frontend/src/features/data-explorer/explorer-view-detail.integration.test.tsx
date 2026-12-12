import { create as createProto } from "@bufbuild/protobuf";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  rs,
  test,
} from "@rstest/core";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { toast } from "@ui-sdk/react/toast";
import { Toaster } from "@/components/ui/toast";
import { ViewDetail } from "@/features/data-explorer/explorer-view-detail";
import {
  requestAgentApproval,
  useAgentAccessStore,
} from "@/features/user-settings/agent-access";
import {
  ListTableColumnsResponseSchema,
  ListTableConstraintsResponseSchema,
  ListTableIndexesResponseSchema,
  TableIndexSchema,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import {
  ListViewDependenciesResponseSchema,
  RefreshMaterializedViewMode,
  View_ViewType,
  ViewDependency_Direction,
  ViewDependency_RelationType,
  ViewDependencySchema,
  ViewSchema,
} from "@/protogen/querylane/console/v1alpha1/view_pb";

const COLUMNS_TAB_PATTERN = /Columns/u;
const DEPENDENCIES_TAB_PATTERN = /Dependencies/u;
const INDEXES_TAB_PATTERN = /Indexes/u;
const SALES_ORDERS_PATTERN = /sales\.orders/u;

const { tableApi, useExplainQueryMock, viewApi } = rs.hoisted(
  (): {
    tableApi: {
      columns: {
        data: unknown;
        error: Error | null;
        isLoading: boolean;
        refetch: ReturnType<typeof rs.fn>;
      };
      constraints: {
        data: unknown;
        error: Error | null;
        isLoading: boolean;
        refetch: ReturnType<typeof rs.fn>;
      };
      indexes: {
        data: unknown;
        error: Error | null;
        isLoading: boolean;
        refetch: ReturnType<typeof rs.fn>;
      };
    };
    useExplainQueryMock: ReturnType<typeof rs.fn>;
    viewApi: {
      dependencies: {
        data: unknown;
        error: Error | null;
        fetchNextPage: ReturnType<typeof rs.fn>;
        hasNextPage: boolean;
        isFetchingNextPage: boolean;
        isLoading: boolean;
        refetch: ReturnType<typeof rs.fn>;
      };
      refresh: {
        error: Error | null;
        isPending: boolean;
        mutateAsync: ReturnType<typeof rs.fn>;
        reset: ReturnType<typeof rs.fn>;
      };
    };
  } => ({
    tableApi: {
      columns: {
        data: undefined,
        error: null as Error | null,
        isLoading: false,
        refetch: rs.fn(),
      },
      constraints: {
        data: undefined,
        error: null as Error | null,
        isLoading: false,
        refetch: rs.fn(),
      },
      indexes: {
        data: undefined,
        error: null as Error | null,
        isLoading: false,
        refetch: rs.fn(),
      },
    },
    useExplainQueryMock: rs.fn(),
    viewApi: {
      dependencies: {
        data: undefined,
        error: null as Error | null,
        fetchNextPage: rs.fn(),
        hasNextPage: false,
        isFetchingNextPage: false,
        isLoading: false,
        refetch: rs.fn(),
      },
      refresh: {
        error: null as Error | null,
        isPending: false,
        mutateAsync: rs.fn(),
        reset: rs.fn(),
      },
    },
  })
);

rs.mock("@/hooks/api/console", () => ({
  usePermissions: () => ({
    can: () => true,
    isLoaded: true,
    publicDemo: false,
    unavailableReason: () => undefined,
  }),
}));

rs.mock("@tanstack/react-router", () => ({
  Link: MockLink,
}));

rs.mock("@/components/data-grid/table-data-grid/table-data-grid", () => ({
  TableDataGrid: MockTableDataGrid,
}));

rs.mock("@/hooks/api/table", () => ({
  useListTableColumnsQuery: () => tableApi.columns,
  useListTableConstraintsQuery: () => tableApi.constraints,
  useListTableIndexesQuery: () => tableApi.indexes,
}));

rs.mock("@/hooks/api/view", () => ({
  useListViewDependenciesQuery: () => viewApi.dependencies,
  useRefreshMaterializedViewMutation: () => viewApi.refresh,
}));

rs.mock("@/hooks/api/sql", () => ({
  useExplainQuery: useExplainQueryMock,
}));

beforeEach(() => {
  useExplainQueryMock.mockReset();
  useExplainQueryMock.mockReturnValue({
    data: undefined,
    error: null,
    isFetching: false,
  });
  tableApi.columns.data = createProto(ListTableColumnsResponseSchema, {
    columns: [],
  });
  tableApi.columns.error = null;
  tableApi.columns.isLoading = false;
  tableApi.constraints.data = createProto(ListTableConstraintsResponseSchema, {
    constraints: [],
  });
  tableApi.constraints.error = null;
  tableApi.constraints.isLoading = false;
  tableApi.indexes.data = createProto(ListTableIndexesResponseSchema, {
    indexes: [
      createProto(TableIndexSchema, {
        indexName: "daily_revenue_refresh_idx",
        isUnique: true,
        isValid: true,
        keyColumns: ["day"],
      }),
    ],
  });
  tableApi.indexes.error = null;
  tableApi.indexes.isLoading = false;
  viewApi.dependencies.data = {
    pages: [
      createProto(ListViewDependenciesResponseSchema, {
        viewDependencies: [
          createProto(ViewDependencySchema, {
            direction: ViewDependency_Direction.UPSTREAM,
            displayName: "orders",
            name: "instances/prod/databases/app/schemas/public/views/daily_revenue/viewDependencies/edge",
            relation:
              "instances/prod/databases/app/schemas/sales/tables/orders",
            relationType: ViewDependency_RelationType.TABLE,
            schemaName: "sales",
          }),
        ],
      }),
    ],
  };
  viewApi.dependencies.fetchNextPage.mockReset();
  viewApi.dependencies.fetchNextPage.mockResolvedValue({});
  viewApi.dependencies.hasNextPage = false;
  viewApi.dependencies.isFetchingNextPage = false;
  viewApi.refresh.error = null;
  viewApi.refresh.isPending = false;
  viewApi.refresh.mutateAsync.mockReset();
  viewApi.refresh.mutateAsync.mockResolvedValue({});
  viewApi.refresh.reset.mockReset();
});

afterEach(() => {
  toast.dismiss();
  cleanup();
});

describe("view detail integration", () => {
  test("operates a materialized view through data, metadata, dependencies, definition, and refresh", async () => {
    const user = userEvent.setup();
    const name =
      "instances/prod/databases/app/schemas/public/views/daily_revenue";
    render(
      <>
        <Toaster />
        <ViewDetail
          databaseId="app"
          instanceId="prod"
          schemaName="public"
          view={createProto(ViewSchema, {
            definition: "SELECT day, total FROM sales.orders",
            displayName: "daily_revenue",
            isPopulated: true,
            name,
            rowCount: 42n,
            sizeBytes: 8192n,
            viewType: View_ViewType.MATERIALIZED,
          })}
          viewName="daily_revenue"
        />
      </>
    );

    expect(screen.getByRole("tab", { name: "Data" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: COLUMNS_TAB_PATTERN })).toBeTruthy();
    expect(screen.getByRole("tab", { name: INDEXES_TAB_PATTERN })).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: DEPENDENCIES_TAB_PATTERN })
    ).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Definition" })).toBeTruthy();
    expect(screen.getByText("Concurrent ready")).toBeTruthy();
    expect(screen.getByText("Materialized rows")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Purpose" })).toBeNull();

    await user.click(
      screen.getByRole("tab", { name: DEPENDENCIES_TAB_PATTERN })
    );
    expect(
      screen.getByRole("link", { name: SALES_ORDERS_PATTERN })
    ).toBeTruthy();
    expect(screen.getByText("Upstream")).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: "Refresh materialized view" })
    );
    expect(
      screen.getByRole("heading", { name: "Refresh daily_revenue" })
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Refresh concurrently" })
    );
    expect(viewApi.refresh.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: RefreshMaterializedViewMode.CONCURRENT,
        name,
        signal: expect.any(AbortSignal) as unknown,
      })
    );
    expect(await screen.findByText("Materialized view refreshed")).toBeTruthy();
  });

  test("keeps unpopulated views read-safe and disables concurrent refresh", async () => {
    const user = userEvent.setup();
    render(
      <ViewDetail
        databaseId="app"
        instanceId="prod"
        schemaName="public"
        view={createProto(ViewSchema, {
          displayName: "empty_rollup",
          isPopulated: false,
          name: "instances/prod/databases/app/schemas/public/views/empty_rollup",
          viewType: View_ViewType.MATERIALIZED,
        })}
        viewName="empty_rollup"
      />
    );

    expect(screen.getByText("No stored rows")).toBeTruthy();
    expect(
      screen.getByText(
        "Refresh this materialized view before reading its stored rows."
      )
    ).toBeTruthy();
    expect(screen.getByText("Standard only")).toBeTruthy();
    expect(screen.queryByText("Materialized rows")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "Refresh materialized view" })
    );
    expect(
      screen.queryByRole("button", { name: "Refresh concurrently" })
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Refresh normally" })
    ).toBeTruthy();
  });

  test("does not claim standard-only refresh before index metadata loads", () => {
    tableApi.indexes.data = undefined;
    tableApi.indexes.isLoading = true;

    render(
      <ViewDetail
        view={createProto(ViewSchema, {
          displayName: "daily_revenue",
          isPopulated: true,
          name: "instances/prod/databases/app/schemas/public/views/daily_revenue",
          viewType: View_ViewType.MATERIALIZED,
        })}
        viewName="daily_revenue"
      />
    );

    expect(screen.getByText("Checking…")).toBeTruthy();
    expect(screen.queryByText("Standard only")).toBeNull();
  });
});

describe("standard view detail integration", () => {
  test("shows an empty state when returned notices are blank", async () => {
    const user = userEvent.setup();
    useExplainQueryMock.mockReturnValue({
      data: {
        notices: ["   "],
      },
      error: null,
      isFetching: false,
    });

    render(
      <ViewDetail
        view={createProto(ViewSchema, {
          definition: "SELECT * FROM sales.orders;",
          displayName: "daily_paid_revenue",
          name: "instances/prod/databases/app/schemas/public/views/daily_paid_revenue",
          owner: "analytics_owner",
          viewType: View_ViewType.STANDARD,
        })}
        viewName="daily_paid_revenue"
      />
    );

    await user.click(
      screen.getByRole("button", { name: "Check database notices" })
    );

    expect(screen.getByText("No database notices returned.")).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Returned notices" })
    ).toBeNull();
  });

  test("keeps standard views focused on metadata without materialized stats", () => {
    render(
      <ViewDetail
        view={createProto(ViewSchema, {
          displayName: "active_accounts",
          name: "instances/prod/databases/app/schemas/public/views/active_accounts",
          owner: "app_owner",
          viewType: View_ViewType.STANDARD,
        })}
        viewName="active_accounts"
      />
    );

    expect(
      screen.getByRole("heading", { name: "active_accounts" })
    ).toBeTruthy();
    expect(screen.getByText("View · owner: app_owner")).toBeTruthy();
    expect(screen.queryByText("Populated")).toBeNull();
    expect(screen.queryByText("Size")).toBeNull();
  });
});

function MockLink({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string | undefined;
}) {
  return (
    <a className={className} href="#dependency">
      {children}
    </a>
  );
}

function MockTableDataGrid({
  children,
}: {
  children?: (state: {
    grid: React.ReactNode;
    lastFetchedLabel: string;
  }) => React.ReactNode;
}) {
  const grid = <div>Materialized rows</div>;
  return children
    ? children({ grid, lastFetchedLabel: "Last fetched just now" })
    : grid;
}

test("both materialized-view refresh modes remain human-operated", async () => {
  const user = userEvent.setup();
  const agent = createAgent({
    allow: (action, { signal }) => requestAgentApproval(action, signal),
  });
  useAgentAccessStore.getState().setEnabled(true);
  try {
    render(
      <ViewDetail
        databaseId="app"
        instanceId="prod"
        schemaName="public"
        view={createProto(ViewSchema, {
          name: "instances/prod/databases/app/schemas/public/views/daily_revenue",
          displayName: "daily_revenue",
          isPopulated: true,
          viewType: View_ViewType.MATERIALIZED,
        })}
        viewName="daily_revenue"
      />
    );
    await user.click(
      screen.getByRole("button", { name: "Refresh materialized view" })
    );
    await Promise.all(
      ["Refresh normally", "Refresh concurrently"].map(async (label) => {
        expect(screen.getByRole("button", { name: label })).toBeTruthy();
        const result = await agent.act({
          steps: [{ ref: label, action: "press" }],
        });
        expect(result.ok).toBe(false);
      })
    );
    expect(viewApi.refresh.mutateAsync).not.toHaveBeenCalled();
    expect(useAgentAccessStore.getState().approval).toBeNull();
  } finally {
    useAgentAccessStore.getState().setEnabled(false);
  }
});
