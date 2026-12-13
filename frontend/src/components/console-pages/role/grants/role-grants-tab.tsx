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

function grantsTableSourceForView(view: GrantsView) {
  if (view.kind === "schema") {
    return "direct";
  }

  if (view.kind !== "reach") {
    return undefined;
  }

  switch (view.reach) {
    case "owns":
      return "owned";
    case "public":
      return "public";
    case "defaults":
      return undefined;
    default:
      return view.reach satisfies never;
  }
}

interface GrantsTableQueryResult {
  error: unknown;
  grants: ObjectGrant[];
  isPending: boolean;
  nextPageToken: string;
  ownedObjects: OwnedObject[];
}

function buildRoleGrantsTableSlice(
  activeFilter: RoleGrantsTableFilter | undefined,
  queryResults: Record<RoleGrantsTableSource, GrantsTableQueryResult>
) {
  if (!activeFilter) {
    return undefined;
  }

  const result = queryResults[activeFilter.source];

  return {
    error: result.error,
    filter: activeFilter.filter,
    grantObjects: aggregateGrants(result.grants),
    isPending: result.isPending,
    ownedObjects: result.ownedObjects,
    partial: Boolean(result.nextPageToken),
    source: activeFilter.source,
  } satisfies RoleGrantsTableSlice | undefined;
}

function selectActiveTableFilter(
  tableFilter: RoleGrantsTableFilter | null,
  activeSource: RoleGrantsTableSource | undefined
) {
  return tableFilter && tableFilter.source === activeSource
    ? tableFilter
    : undefined;
}

function settleTableFilter(
  tableFilter: RoleGrantsTableFilter | null,
  debouncedTableFilter: RoleGrantsTableFilter | null
) {
  return tableFilter?.source === "direct" ? tableFilter : debouncedTableFilter;
}

function filterInputForSource(
  activeFilter: RoleGrantsTableFilter | undefined,
  source: RoleGrantsTableFilter["source"]
) {
  return activeFilter?.source === source ? { filter: activeFilter.filter } : {};
}

function ServerFilteredGrantsSection({
  queryScope,
  ...props
}: GrantsSectionViewProps & { queryScope: RoleGrantsQueryScope }) {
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
}

function GrantsSection(props: GrantsSectionProps) {
  const { queryScope, ...viewProps } = props;

  return queryScope ? (
    <ServerFilteredGrantsSection {...viewProps} queryScope={queryScope} />
  ) : (
    <GrantsSectionView {...viewProps} />
  );
}

export { GrantsSection };
