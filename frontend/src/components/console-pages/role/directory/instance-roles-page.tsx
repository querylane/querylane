import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  PageHeader,
  ResourcePageState,
} from "@/components/console-pages/layout/console-layout";
import { RolesAccessMapCanvas } from "@/components/console-pages/role/access-map/roles-access-map-canvas";
import { buildRolesAccessMapModel } from "@/components/console-pages/role/access-map/roles-access-map-model";
import { RolesAccessMapNotice } from "@/components/console-pages/role/access-map/roles-access-map-notice";
import { COLUMNS } from "@/components/console-pages/role/directory/directory-columns";
import { RolesDetailsContent } from "@/components/console-pages/role/directory/directory-content";
import type { KindFilter } from "@/components/console-pages/role/directory/role-filters";
import {
  normalizeRolesNavigateSearch,
  ROLE_TYPE_FILTERS,
  roleMapVisibilityForType,
  roleMatchesTableFilters,
} from "@/components/console-pages/role/directory/role-filters";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/layout/tabs";
import { listColumnDefinitions } from "@/components/ui/tables/data-table/columns";
import { DataTableFacetedFilter } from "@/components/ui/tables/data-table/facet-filter";
import { DataTableFilter } from "@/components/ui/tables/data-table/filter";
import { useRolesAccessMapResourcesQuery } from "@/hooks/api/role/access-map";
import {
  rolesForInstanceQueryInput,
  useListAllRolesQuery,
} from "@/hooks/api/role/directory";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { SERVER_FILTER_DEBOUNCE_MS } from "@/lib/domain/aip-filter";
import { buildRoleFilter } from "@/lib/domain/role-filter";
import type { InstanceRolesTab } from "@/lib/instance/roles-search";
import {
  isInstanceRolesTab,
  isInstanceRolesType,
} from "@/lib/instance/roles-search";
import { useListColumnSelection } from "@/lib/lists/columns";
import { listReadMask } from "@/lib/lists/read-mask";
import type { RoleKind } from "@/lib/roles/kinds";
import { deriveRoleKind } from "@/lib/roles/kinds";
import { roleIdOf } from "@/lib/roles/members";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";
import type { UrlTableSearchRoute } from "@/lib/routes/search-state";
import { useUrlTableSearch } from "@/lib/routes/search-state";
import { handleAsyncAction } from "@/lib/ui-action";
import { isNonEmptyString } from "@/lib/value-guards";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

const accessMapResultIsPartial = (
  result:
    | {
        budgetSkippedRequestCount: number;
        truncatedRequestCount: number;
      }
    | undefined
) =>
  (result?.truncatedRequestCount ?? 0) +
    (result?.budgetSkippedRequestCount ?? 0) >
  0;

const summarizeRoles = (roles: Role[]) => {
  const counts: Record<KindFilter, number> = {
    all: roles.length,
    builtin: 0,
    group: 0,
    login: 0,
    repl: 0,
    super: 0,
  };

  let loginCount = 0;

  const kinds = roles.map((role) => {
    const kind = deriveRoleKind(role);

    counts[kind] += 1;

    if (role.attributes?.canLogin === true) {
      loginCount += 1;
    }

    return kind;
  });

  return { counts, kinds, loginCount };
};

const rolesDescription = (
  counts: Record<KindFilter, number>,
  loginCount: number
) => {
  const roleUnit = counts.all === 1 ? "role" : "roles";
  const groupUnit = counts.group === 1 ? "group" : "groups";

  return `${counts.all} ${roleUnit} · ${loginCount} can log in · ${counts.group} ${groupUnit} · ${counts.builtin} built-in`;
};

const rolesPageDescription = (
  counts: ReturnType<typeof summarizeRoles>["counts"],
  loginCount: number,
  partial: boolean
) => {
  const description = rolesDescription(counts, loginCount);

  return partial ? `${description} · first 5,000 shown` : description;
};

const shouldLoadAccessMap = (activeTab: InstanceRolesTab, roleCount: number) =>
  activeTab === "map" && roleCount > 0;

const selectRoleMapData = ({
  builtInRoleCount,
  roles,
  showBuiltInRoles,
  type,
}: {
  builtInRoleCount: number;
  roles: Role[];
  showBuiltInRoles: boolean;
  type: RoleKind | undefined;
}) => {
  const visibility = roleMapVisibilityForType(type, showBuiltInRoles);

  return {
    builtInRoleCount: type === undefined ? builtInRoleCount : 0,
    roles: roles.filter((role) => visibility[deriveRoleKind(role)]),
    visibility,
  };
};

const roleSummaryQueryInput = (
  instanceId: string,
  tab: InstanceRolesTab,
  readMask: ReturnType<typeof listReadMask>
) => ({
  ...rolesForInstanceQueryInput(instanceId),
  ...(tab === "details" ? { readMask } : {}),
});

const InstanceRolesPage = ({
  instanceId,
  searchRoute,
  tab,
  type,
}: {
  instanceId: string;
  searchRoute: UrlTableSearchRoute;
  tab?: InstanceRolesTab | undefined;
  type?: RoleKind | undefined;
}) => {
  const [filter, setFilter] = useUrlTableSearch(searchRoute);

  const [roleSelectedNodeId, setRoleSelectedNodeId] = useState<string | null>(
    null
  );

  const [showBuiltInRoles, setShowBuiltInRoles] = useState(false);
  const navigate = useNavigate({ from: searchRoute });

  const [optimisticTab, setOptimisticTab] =
    useState<InstanceRolesTab>("details");

  const activeTab = tab ?? optimisticTab;

  const columnOptions = listColumnDefinitions(COLUMNS);

  const columnSelection = useListColumnSelection(
    "instance-roles",
    columnOptions
  );

  const readMask = listReadMask(
    undefined,
    {
      roleName: ["comment"],
      login: [],
      connLimit: [],
    },
    [
      "name",
      "role_name",
      "is_system_role",
      "attributes.can_login",
      "attributes.is_superuser",
      "attributes.can_replicate",
      "attributes.connection_limit",
    ]
  );

  const rolesQuery = useListAllRolesQuery(
    roleSummaryQueryInput(instanceId, activeTab, readMask)
  );

  const roles = rolesQuery.data?.roles ?? [];

  const debouncedFilter = useDebouncedValue(filter, SERVER_FILTER_DEBOUNCE_MS);
  const serverFilter = buildRoleFilter({ query: debouncedFilter, type });

  const filteredRolesQuery = useListAllRolesQuery(
    {
      ...rolesForInstanceQueryInput(instanceId),
      readMask,
      ...(isNonEmptyString(serverFilter) ? { filter: serverFilter } : {}),
    },
    { enabled: activeTab === "details" }
  );

  const tableRoles = (filteredRolesQuery.data?.roles ?? []).filter((role) =>
    roleMatchesTableFilters(role, filter, type)
  );

  const { counts, loginCount } = summarizeRoles(roles);

  const {
    builtInRoleCount,
    roles: accessMapRoles,
    visibility: roleMapVisibility,
  } = selectRoleMapData({
    builtInRoleCount: counts.builtin,
    roles,
    showBuiltInRoles,
    type,
  });

  const accessMapResourcesQuery = useRolesAccessMapResourcesQuery(
    { instanceId, roles: accessMapRoles },
    { enabled: shouldLoadAccessMap(activeTab, roles.length) }
  );

  const accessMapIsPartial = accessMapResultIsPartial(
    accessMapResourcesQuery.data
  );

  const roleMapModel = buildRolesAccessMapModel({
    publicAccess: accessMapResourcesQuery.data?.publicAccess ?? [],
    roleAccess: accessMapResourcesQuery.data?.roleAccess ?? [],
    roles,
    search: filter,
    visibleKinds: roleMapVisibility,
  });

  const handleBuiltInRolesVisibilityChange = (visible: boolean) => {
    setShowBuiltInRoles(visible);

    setRoleSelectedNodeId(null);
  };

  const handleRolesTabChange = (next: string | null) => {
    if (next === null || !isInstanceRolesTab(next)) {
      return;
    }

    setOptimisticTab(next);

    handleNavigationResult(
      navigate({
        params: { instanceId },
        replace: false,
        resetScroll: false,
        search: (previous) => ({
          ...previous,
          ...normalizeRolesNavigateSearch(previous),
          tab: next === "details" ? undefined : next,
        }),
        to: "/instances/$instanceId/roles",
      }),
      { area: "roles.tab" }
    );
  };

  const handleRoleTypeChange = (nextType: RoleKind | undefined) => {
    handleNavigationResult(
      navigate({
        params: { instanceId },
        replace: false,
        resetScroll: false,
        search: (previous) => ({
          ...previous,
          ...normalizeRolesNavigateSearch(previous),
          type: nextType,
        }),
        to: "/instances/$instanceId/roles",
      }),
      { area: "roles.type-filter" }
    );
  };

  const handleOpenRole = (role: Role) => {
    handleNavigationResult(
      navigate({
        params: { instanceId, roleId: roleIdOf(role) },
        search: {},
        to: "/instances/$instanceId/roles/$roleId",
      }),
      { area: "roles.open-detail" }
    );
  };

  const rolesDetailsContent = (
    <RolesDetailsContent
      columnSelection={columnSelection}
      error={filteredRolesQuery.error}
      filter={filter}
      isPending={filteredRolesQuery.isPending}
      onFilterChange={handleAsyncAction(setFilter)}
      onOpenRole={handleOpenRole}
      partial={Boolean(filteredRolesQuery.data?.nextPageToken)}
      roleCount={roles.length}
      roles={tableRoles}
    />
  );

  const rolesMapContent = (
    <div className="grid gap-3">
      {accessMapResourcesQuery.status === "pending" ? (
        <output className="block text-sm text-muted-foreground">
          Loading role object access.
        </output>
      ) : null}
      {accessMapResourcesQuery.error ? (
        <p className="text-sm text-destructive" role="alert">
          Object access failed to load: {accessMapResourcesQuery.error.message}
        </p>
      ) : null}
      <RolesAccessMapNotice
        failedRequestCount={
          accessMapResourcesQuery.data?.failedRequestCount ?? 0
        }
        kind="failed"
      />
      <RolesAccessMapNotice kind="partial" visible={accessMapIsPartial} />
      <RolesAccessMapCanvas
        builtInRoleCount={builtInRoleCount}
        failedRequestCount={
          accessMapResourcesQuery.data?.failedRequestCount ?? 0
        }
        isLoading={accessMapResourcesQuery.isPending}
        model={roleMapModel}
        onSelectNode={setRoleSelectedNodeId}
        onShowBuiltInRolesChange={handleBuiltInRolesVisibilityChange}
        partial={accessMapIsPartial}
        selectedNodeId={roleSelectedNodeId}
        showBuiltInRoles={roleMapVisibility.builtin}
      />
    </div>
  );

  const handleRoleFacetChange = (values: string[]) => {
    handleRoleTypeChange(values.find((value) => isInstanceRolesType(value)));
  };

  return (
    <ResourcePageState
      area="console.roles"
      error={rolesQuery.error}
      hasData={Boolean(rolesQuery.data)}
      loading={rolesQuery.isPending}
      retry={rolesQuery.refetch}
      title="Roles"
    >
      <div className="flex w-full flex-col gap-6">
        <PageHeader
          description={rolesPageDescription(
            counts,
            loginCount,
            Boolean(rolesQuery.data?.nextPageToken)
          )}
          eyebrow="Instance"
          title="Roles"
        />

        <Tabs
          className="w-full"
          onValueChange={handleRolesTabChange}
          value={activeTab}
        >
          <div className="flex min-w-0 flex-wrap items-start gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <div className="min-w-0 sm:flex-none">
                <DataTableFilter
                  onChange={handleAsyncAction(setFilter)}
                  placeholder="Search roles…"
                  value={filter}
                />
              </div>
              <DataTableFacetedFilter
                onSelectedValuesChange={handleRoleFacetChange}
                options={ROLE_TYPE_FILTERS.map((entry) => ({
                  count: counts[entry.id],
                  label: entry.label,
                  value: entry.id,
                }))}
                selectedValues={[type].filter((value) =>
                  isInstanceRolesType(value)
                )}
                singleSelect={true}
                title="Type"
              />
            </div>
            <TabsList className="shrink-0 basis-full group-data-horizontal/tabs:h-8 sm:basis-auto">
              <TabsTrigger value="details">Table</TabsTrigger>
              <TabsTrigger value="map">Access map</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent className="mt-1" value="details">
            {rolesDetailsContent}
          </TabsContent>
          <TabsContent className="mt-1" value="map">
            {rolesMapContent}
          </TabsContent>
        </Tabs>
      </div>
    </ResourcePageState>
  );
};

export { InstanceRolesPage };
