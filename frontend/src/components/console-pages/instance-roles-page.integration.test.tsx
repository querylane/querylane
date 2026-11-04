import { create } from "@bufbuild/protobuf";
import { FieldMaskSchema } from "@bufbuild/protobuf/wkt";
import { afterEach, describe, expect, rs, test } from "@rstest/core";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InstanceRolesPage } from "@/components/console-pages/instance-roles-page";
import {
  GrantObjectType,
  ObjectGrantSchema,
  OwnedObjectSchema,
  RoleAttributesSchema,
  RoleMembershipSchema,
  RoleSchema,
} from "@/protogen/querylane/console/v1alpha1/role_pb";
import { actSynchronous } from "@/test/async-act";

const ROLE_HEADER_PATTERN = /Role/u;
const ZERO_ROLES_PATTERN = /0 roles/u;
const PAGE_ONE_LABEL_PATTERN = /Page 1 of/u;

const mocks = rs.hoisted(
  (): {
    accessMapPending: boolean;
    accessMapRoleNames: string[];
    budgetSkippedRequestCount: number;
    failedRequestCount: number;
    filteredRolesError: unknown;
    filteredRolesPending: boolean;
    filteredRolesRefetch: ReturnType<typeof rs.fn>;
    flushSearch: ReturnType<typeof rs.fn<() => Promise<boolean>>>;
    navigate: ReturnType<
      typeof rs.fn<
        (options: {
          search: (previous: Record<string, unknown>) => unknown;
        }) => unknown
      >
    >;
    roleQueryInputs: {
      filter?: string;
      parent: string;
    }[];
    rolesError: unknown;
    rolesPending: boolean;
    rolesRefetch: ReturnType<typeof rs.fn>;
    setSorting: ReturnType<typeof rs.fn>;
    sorting: { desc: boolean; id: string }[];
    tableSearch: string;
    truncatedRequestCount: number;
  } => ({
    accessMapPending: false,
    accessMapRoleNames: [] as string[],
    budgetSkippedRequestCount: 0,
    failedRequestCount: 0,
    filteredRolesError: null,
    filteredRolesPending: false,
    filteredRolesRefetch: rs.fn(() => Promise.resolve(undefined)),
    flushSearch: rs.fn(() => Promise.resolve(true)),
    navigate: rs.fn(() => Promise.resolve(undefined)),
    roleQueryInputs: [] as {
      filter?: string;
      parent: string;
    }[],
    rolesError: null,
    rolesPending: false,
    rolesRefetch: rs.fn(() => Promise.resolve(undefined)),
    setSorting: rs.fn(),
    sorting: [{ desc: false, id: "roleName" }],
    tableSearch: "",
    truncatedRequestCount: 0,
  })
);

rs.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
}));

rs.mock("@/lib/url-search-state", () => ({
  useUrlTableSearch: () =>
    [
      mocks.tableSearch,
      rs.fn(() => Promise.resolve()),
      mocks.flushSearch,
    ] as const,
  useUrlTableSorting: () => [mocks.sorting, mocks.setSorting] as const,
}));

rs.mock("@/hooks/api/role", () => ({
  rolesForInstanceQueryInput: (instanceId: string) => ({
    parent: `instances/${instanceId}`,
  }),
  useListAllRolesQuery: (input: { filter?: string; parent: string }) => {
    mocks.roleQueryInputs.push(input);
    const isFiltered = input.filter !== undefined;
    const isPending = isFiltered
      ? mocks.filteredRolesPending
      : mocks.rolesPending;
    const error = isFiltered ? mocks.filteredRolesError : mocks.rolesError;
    const refetch = isFiltered
      ? mocks.filteredRolesRefetch
      : mocks.rolesRefetch;
    return {
      data:
        isPending || Boolean(error)
          ? undefined
          : {
              nextPageToken: "",
              roles: [
                create(RoleSchema, {
                  attributes: create(RoleAttributesSchema, { canLogin: true }),
                  memberOf: [
                    create(RoleMembershipSchema, {
                      role: "instances/prod/roles/app_group",
                      roleName: "app_group",
                    }),
                  ],
                  name: "instances/prod/roles/app_user",
                  roleName: "app_user",
                }),
                create(RoleSchema, {
                  attributes: create(RoleAttributesSchema, { canLogin: false }),
                  name: "instances/prod/roles/app_group",
                  roleName: "app_group",
                }),
                create(RoleSchema, {
                  attributes: create(RoleAttributesSchema, {
                    canLogin: true,
                    canReplicate: true,
                  }),
                  name: "instances/prod/roles/replicator",
                  roleName: "replicator",
                }),
                create(RoleSchema, {
                  attributes: create(RoleAttributesSchema, {
                    canLogin: true,
                    isSuperuser: true,
                  }),
                  name: "instances/prod/roles/postgres",
                  roleName: "postgres",
                }),
                create(RoleSchema, {
                  isSystemRole: true,
                  name: "instances/prod/roles/pg_read_all_data",
                  roleName: "pg_read_all_data",
                }),
              ],
            },
      error,
      isFetching: isPending,
      isPending,
      refetch,
    };
  },
  useRolesAccessMapResourcesQuery: (input: {
    roles: {
      roleName: string;
    }[];
  }) => {
    mocks.accessMapRoleNames = input.roles.map((role) => role.roleName);
    const result = {
      data: {
        budgetSkippedRequestCount: mocks.budgetSkippedRequestCount,
        failedRequestCount: mocks.failedRequestCount,
        publicAccess: [
          {
            databaseId: "logistics",
            databaseName: "logistics",
            grants: [
              create(ObjectGrantSchema, {
                objectType: GrantObjectType.SCHEMA,
                privilege: "USAGE",
                schemaName: "public",
              }),
            ],
          },
        ],
        roleAccess: [
          {
            databaseId: "logistics",
            databaseName: "logistics",
            grants: [
              create(ObjectGrantSchema, {
                objectName: "orders",
                objectType: GrantObjectType.TABLE,
                privilege: "SELECT",
                schemaName: "shipping",
              }),
            ],
            ownedObjects: [
              create(OwnedObjectSchema, {
                objectName: "logistics",
                objectType: GrantObjectType.DATABASE,
              }),
            ],
            roleId: "app_user",
            roleName: "app_user",
          },
        ],
        truncatedRequestCount: mocks.truncatedRequestCount,
      },
      error: null,
      isPending: mocks.accessMapPending,
    };
    if (mocks.accessMapPending) {
      result.data.publicAccess = [];
      result.data.roleAccess = [];
    }
    return result;
  },
}));

afterEach(() => {
  rs.useRealTimers();
  mocks.accessMapPending = false;
  mocks.accessMapRoleNames = [];
  mocks.budgetSkippedRequestCount = 0;
  mocks.failedRequestCount = 0;
  mocks.filteredRolesError = null;
  mocks.filteredRolesPending = false;
  mocks.roleQueryInputs = [];
  mocks.rolesError = null;
  mocks.rolesPending = false;
  mocks.sorting = [{ desc: false, id: "roleName" }];
  cleanup();
  rs.clearAllMocks();
  mocks.flushSearch.mockResolvedValue(true);
  mocks.tableSearch = "";
  mocks.truncatedRequestCount = 0;
});

describe("instance roles page", () => {
  test("debounces role search requests", async () => {
    rs.useFakeTimers();
    const { rerender } = render(
      <InstanceRolesPage
        instanceId="prod"
        searchRoute="/instances/$instanceId/roles/"
        tab={undefined}
        type={undefined}
      />
    );
    mocks.roleQueryInputs = [];
    mocks.tableSearch = "post";

    rerender(
      <InstanceRolesPage
        instanceId="prod"
        searchRoute="/instances/$instanceId/roles/"
        tab={undefined}
        type={undefined}
      />
    );

    expect(mocks.roleQueryInputs).not.toContainEqual({
      filter: 'role_name:"post"',
      parent: "instances/prod",
      readMask: create(FieldMaskSchema, {
        paths: [
          "attributes.can_login",
          "attributes.can_replicate",
          "attributes.connection_limit",
          "attributes.is_superuser",
          "comment",
          "is_system_role",
          "name",
          "role_name",
        ],
      }),
    });
    await actSynchronous(act, () => {
      rs.advanceTimersByTime(200);
    });
    expect(mocks.roleQueryInputs).toContainEqual({
      filter: 'role_name:"post"',
      parent: "instances/prod",
      readMask: create(FieldMaskSchema, {
        paths: [
          "attributes.can_login",
          "attributes.can_replicate",
          "attributes.connection_limit",
          "attributes.is_superuser",
          "comment",
          "is_system_role",
          "name",
          "role_name",
        ],
      }),
    });
  });

  test("hydrates the access map tab from URL search and shows object access", async () => {
    const user = userEvent.setup();

    render(
      <InstanceRolesPage
        instanceId="prod"
        searchRoute="/instances/$instanceId/roles/"
        tab="map"
        type="login"
      />
    );

    expect(
      screen
        .getByRole("tab", { name: "Access map" })
        .getAttribute("aria-selected")
    ).toBe("true");
    expect(screen.getByLabelText("Role access map")).toBeTruthy();
    expect(screen.getByText("Objects")).toBeTruthy();
    expect(screen.getByText("orders")).toBeTruthy();
    expect(screen.getByText("logistics")).toBeTruthy();
    expect(screen.getByText("PUBLIC")).toBeTruthy();
    expect(screen.getByPlaceholderText("Search roles…")).toBeTruthy();
    expect(mocks.accessMapRoleNames).toEqual(["app_user"]);

    await user.click(screen.getByRole("tab", { name: "Table" }));

    const navigateCall = mocks.navigate.mock.calls[0]?.[0];
    if (!navigateCall) {
      throw new Error("Expected navigation call");
    }
    expect(
      navigateCall.search({ q: "app", tab: "map", type: "login" })
    ).toEqual({
      columnOrder: undefined,
      columns: undefined,
      listSort: undefined,
      q: "app",
      sort: undefined,
      tab: undefined,
      type: "login",
    });
  });

  test("hides built-in roles until they are enabled from the map view", async () => {
    const user = userEvent.setup();

    render(
      <InstanceRolesPage
        instanceId="prod"
        searchRoute="/instances/$instanceId/roles/"
        tab="map"
      />
    );

    const canvas = screen.getByLabelText("Role access map");
    expect(canvas.textContent).not.toContain("pg_read_all_data");
    expect(mocks.accessMapRoleNames).not.toContain("pg_read_all_data");

    await user.click(screen.getByRole("button", { name: "View" }));
    await user.click(screen.getByRole("switch", { name: "Built-in roles" }));

    expect(canvas.textContent).toContain("pg_read_all_data");
    expect(mocks.accessMapRoleNames).toContain("pg_read_all_data");
  });

  test("pending roles keep the search input mounted and focused across pending to loaded transition", () => {
    mocks.rolesPending = true;
    const { rerender } = render(
      <InstanceRolesPage
        instanceId="prod"
        searchRoute="/instances/$instanceId/roles/"
        tab={undefined}
        type={undefined}
      />
    );
    const search = screen.getByRole("textbox", { name: "Search roles…" });
    search.focus();
    expect(
      screen.getByRole("columnheader", { name: ROLE_HEADER_PATTERN })
    ).toBeTruthy();
    expect(screen.queryByText(ZERO_ROLES_PATTERN)).toBeNull();
    expect(screen.queryByText(PAGE_ONE_LABEL_PATTERN)).toBeNull();

    mocks.rolesPending = false;
    rerender(
      <InstanceRolesPage
        instanceId="prod"
        searchRoute="/instances/$instanceId/roles/"
        tab={undefined}
        type={undefined}
      />
    );

    expect(screen.getByRole("textbox", { name: "Search roles…" })).toBe(search);
    expect(search.isConnected).toBe(true);
    expect(document.activeElement).toBe(search);
    expect(screen.getByText("app_user")).toBeTruthy();
  });

  test("retry on roles error refetches both summary and filtered queries", async () => {
    const user = userEvent.setup();
    mocks.tableSearch = "app";
    mocks.rolesError = new Error("roles backend down");
    mocks.filteredRolesError = new Error("roles backend down");

    render(
      <InstanceRolesPage
        instanceId="prod"
        searchRoute="/instances/$instanceId/roles/"
        tab={undefined}
        type={undefined}
      />
    );

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.rolesRefetch).toHaveBeenCalledTimes(1);
    expect(mocks.filteredRolesRefetch).toHaveBeenCalledTimes(1);
  });

  test("inline filtered roles error offers retry while keeping the search input mounted", async () => {
    const user = userEvent.setup();
    mocks.tableSearch = "app";
    mocks.filteredRolesError = new Error("filtered query offline");

    render(
      <InstanceRolesPage
        instanceId="prod"
        searchRoute="/instances/$instanceId/roles/"
        tab={undefined}
        type={undefined}
      />
    );

    expect(screen.getByRole("textbox", { name: "Search roles…" })).toBeTruthy();
    expect(screen.getByText("Could not load matching roles.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.filteredRolesRefetch).toHaveBeenCalledTimes(1);
  });
});
