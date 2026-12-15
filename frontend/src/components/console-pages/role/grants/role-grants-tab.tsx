"use client";

import { useState } from "react";
import type { GrantsView } from "@/components/console-pages/role/detail/role-detail-search";
import { aggregateGrants } from "@/components/console-pages/role/grants/model/role-grants-shared";
import type {
  RoleGrantsQueryScope,
  RoleGrantsTableFilter,
  RoleGrantsTableSlice,
  RoleGrantsTableSource,
} from "@/components/console-pages/role/grants/model/role-grants-table-filter";
import { GrantsSectionView } from "@/components/console-pages/role/grants/section-view";
import {
  publicGrantsForDatabaseQueryInput,
  roleGrantsForDatabaseQueryInput,
  useListPublicGrantsQuery,
  useListRoleGrantsQuery,
} from "@/hooks/api/role/grants";
import {
  roleOwnedObjectsForDatabaseQueryInput,
  useListRoleOwnedObjectsQuery,
} from "@/hooks/api/role/owned-objects";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { SERVER_FILTER_DEBOUNCE_MS } from "@/lib/domain/aip-filter";
import type {
  ObjectGrant,
  OwnedObject,
} from "@/protogen/querylane/console/v1alpha1/role_pb";

type GrantsSectionViewProps = Parameters<typeof GrantsSectionView>[0];

type GrantsSectionProps = GrantsSectionViewProps & {
  queryScope?: RoleGrantsQueryScope | undefined;
};

const GRANTS_SOURCE_BY_REACH: Record<
  Extract<GrantsView, { kind: "reach" }>["reach"],
  RoleGrantsTableSource | undefined
> = {
  defaults: undefined,
  owns: "owned",
  public: "public",
};

const grantsTableSourceForView = (view: GrantsView) => {
  if (view.kind === "schema") {
    return "direct";
  }

  return view.kind === "reach" ? GRANTS_SOURCE_BY_REACH[view.reach] : undefined;
};

interface GrantsTableQueryResult {
  error: unknown;
  grants: ObjectGrant[];
  isPending: boolean;
  nextPageToken: string;
  ownedObjects: OwnedObject[];
}

const buildRoleGrantsTableSlice = (
  activeFilter: RoleGrantsTableFilter | undefined,
  queryResults: Record<RoleGrantsTableSource, GrantsTableQueryResult>
) => {
  const result = activeFilter ? queryResults[activeFilter.source] : undefined;

  return activeFilter && result
    ? ({
        error: result.error,
        filter: activeFilter.filter,
        grantObjects: aggregateGrants(result.grants),
        isPending: result.isPending,
        ownedObjects: result.ownedObjects,
        partial: Boolean(result.nextPageToken),
        source: activeFilter.source,
      } satisfies RoleGrantsTableSlice)
    : undefined;
};

const selectActiveTableFilter = (
  tableFilter: RoleGrantsTableFilter | null,
  activeSource: RoleGrantsTableSource | undefined
) =>
  tableFilter && tableFilter.source === activeSource ? tableFilter : undefined;

const settleTableFilter = (
  tableFilter: RoleGrantsTableFilter | null,
  debouncedTableFilter: RoleGrantsTableFilter | null
) => (tableFilter?.source === "direct" ? tableFilter : debouncedTableFilter);

const filterInputForSource = (
  activeFilter: RoleGrantsTableFilter | undefined,
  source: RoleGrantsTableFilter["source"]
) => (activeFilter?.source === source ? { filter: activeFilter.filter } : {});

const ServerFilteredGrantsSection = ({
  queryScope,
  ...props
}: GrantsSectionViewProps & { queryScope: RoleGrantsQueryScope }) => {
  const [tableFilter, setTableFilter] = useState<RoleGrantsTableFilter | null>(
    null
  );

  const activeSource = grantsTableSourceForView(props.grantsView);

  const debouncedTableFilter = useDebouncedValue(
    tableFilter,
    SERVER_FILTER_DEBOUNCE_MS
  );

  const settledTableFilter = settleTableFilter(
    tableFilter,
    debouncedTableFilter
  );

  const activeFilter = selectActiveTableFilter(
    settledTableFilter,
    activeSource
  );

  const filterSource = activeFilter?.source;

  const directQuery = useListRoleGrantsQuery(
    roleGrantsForDatabaseQueryInput({
      ...queryScope,
      ...filterInputForSource(activeFilter, "direct"),
    }),
    { enabled: filterSource === "direct" }
  );

  const ownedQuery = useListRoleOwnedObjectsQuery(
    roleOwnedObjectsForDatabaseQueryInput({
      ...queryScope,
      ...filterInputForSource(activeFilter, "owned"),
    }),
    { enabled: filterSource === "owned" }
  );

  const publicQuery = useListPublicGrantsQuery(
    publicGrantsForDatabaseQueryInput({
      databaseId: queryScope.databaseId,
      instanceId: queryScope.instanceId,
      ...filterInputForSource(activeFilter, "public"),
    }),
    { enabled: filterSource === "public" }
  );

  const tableSlice = buildRoleGrantsTableSlice(activeFilter, {
    direct: {
      error: directQuery.error,
      grants: directQuery.data?.grants ?? [],
      isPending: directQuery.isPending,
      nextPageToken: directQuery.data?.nextPageToken ?? "",
      ownedObjects: [],
    },
    owned: {
      error: ownedQuery.error,
      grants: [],
      isPending: ownedQuery.isPending,
      nextPageToken: ownedQuery.data?.nextPageToken ?? "",
      ownedObjects: ownedQuery.data?.ownedObjects ?? [],
    },
    public: {
      error: publicQuery.error,
      grants: publicQuery.data?.grants ?? [],
      isPending: publicQuery.isPending,
      nextPageToken: publicQuery.data?.nextPageToken ?? "",
      ownedObjects: [],
    },
  });

  return (
    <GrantsSectionView
      {...props}
      onTableFilterChange={setTableFilter}
      {...(tableSlice ? { tableSlice } : {})}
    />
  );
};

const GrantsSection = (props: GrantsSectionProps) => {
  const { queryScope, ...viewProps } = props;

  return queryScope ? (
    <ServerFilteredGrantsSection {...viewProps} queryScope={queryScope} />
  ) : (
    <GrantsSectionView {...viewProps} />
  );
};

export { GrantsSection };
