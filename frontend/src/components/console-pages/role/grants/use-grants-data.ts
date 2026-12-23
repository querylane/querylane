"use client";

import { facetStateOf } from "@/components/console-pages/role/detail/detail-state";
import type { FacetStates } from "@/components/console-pages/role/grants/model/facets";
import { aggregateGrants } from "@/components/console-pages/role/grants/model/role-grants-shared";
import {
  roleDefaultPrivilegesForDatabaseQueryInput,
  useListRoleDefaultPrivilegesQuery,
} from "@/hooks/api/role/default-privileges";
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

interface RoleFacetQueryState {
  data: unknown;
  error: unknown;
  isPending: boolean;
}

const buildRoleFacetStates = ({
  defaultPrivilegesQuery,
  facetsEnabled,
  loadFacets,
  ownedObjectsQuery,
  publicGrantsQuery,
}: {
  defaultPrivilegesQuery: RoleFacetQueryState;
  facetsEnabled: boolean;
  loadFacets: boolean;
  ownedObjectsQuery: RoleFacetQueryState;
  publicGrantsQuery: RoleFacetQueryState;
}) => {
  const deferred = facetsEnabled && !loadFacets;

  return {
    defaults: facetStateOf(facetsEnabled, defaultPrivilegesQuery, {
      deferred: deferred && defaultPrivilegesQuery.data === undefined,
    }),
    owned: facetStateOf(facetsEnabled, ownedObjectsQuery, {
      deferred: deferred && ownedObjectsQuery.data === undefined,
    }),
    publicGrants: facetStateOf(facetsEnabled, publicGrantsQuery, {
      deferred: deferred && publicGrantsQuery.data === undefined,
    }),
  } satisfies FacetStates;
};

const useRoleGrants = ({
  effectiveDbId,
  instanceId,
  loadGrants,
  roleId,
}: {
  effectiveDbId: string | null;
  instanceId: string;
  loadGrants: boolean;
  roleId: string;
}) => {
  const queryEnabled = effectiveDbId !== null && loadGrants;

  const grantsQuery = useListRoleGrantsQuery(
    roleGrantsForDatabaseQueryInput({
      databaseId: effectiveDbId ?? "",
      instanceId,
      roleId,
    }),
    { enabled: queryEnabled }
  );

  const grantObjects = aggregateGrants(grantsQuery.data?.grants ?? []);
  const grantSchemaNames = new Set<string>();

  for (const object of grantObjects) {
    if (object.schemaName) {
      grantSchemaNames.add(object.schemaName);
    }
  }

  return {
    grantObjects,
    grantSchemaCount: grantSchemaNames.size,
    grantsDeferred:
      effectiveDbId !== null && !loadGrants && grantsQuery.data === undefined,
    grantsError: grantsQuery.error,
    grantsPartial:
      effectiveDbId !== null && Boolean(grantsQuery.data?.nextPageToken),
    grantsPending: grantsQuery.isPending,
    grantsReady:
      effectiveDbId !== null &&
      grantsQuery.data !== undefined &&
      !grantsQuery.isPending &&
      !grantsQuery.error,
  };
};

const useRoleFacets = ({
  effectiveDbId,
  instanceId,
  isSystem,
  loadFacets,
  roleId,
}: {
  effectiveDbId: string | null;
  instanceId: string;
  isSystem: boolean;
  loadFacets: boolean;
  roleId: string;
}) => {
  const facetsEnabled = effectiveDbId !== null && !isSystem;
  const queryEnabled = facetsEnabled && loadFacets;
  const databaseId = effectiveDbId ?? "";

  const ownedObjectsQuery = useListRoleOwnedObjectsQuery(
    roleOwnedObjectsForDatabaseQueryInput({ databaseId, instanceId, roleId }),
    { enabled: queryEnabled }
  );

  const publicGrantsQuery = useListPublicGrantsQuery(
    publicGrantsForDatabaseQueryInput({ databaseId, instanceId }),
    { enabled: queryEnabled }
  );

  const defaultPrivilegesQuery = useListRoleDefaultPrivilegesQuery(
    roleDefaultPrivilegesForDatabaseQueryInput({
      databaseId,
      instanceId,
      roleId,
    }),
    { enabled: queryEnabled }
  );

  const facetStates = buildRoleFacetStates({
    defaultPrivilegesQuery,
    facetsEnabled,
    loadFacets,
    ownedObjectsQuery,
    publicGrantsQuery,
  });

  return {
    defaultPrivileges: defaultPrivilegesQuery.data?.defaultPrivileges ?? [],
    defaultPrivilegesPartial:
      facetsEnabled && Boolean(defaultPrivilegesQuery.data?.nextPageToken),
    facetStates,
    ownedError: ownedObjectsQuery.error,
    ownedObjects: ownedObjectsQuery.data?.ownedObjects ?? [],
    ownedPartial:
      facetsEnabled && Boolean(ownedObjectsQuery.data?.nextPageToken),
    ownedReady: facetsEnabled && facetStates.owned === "ready",
    publicGrants: publicGrantsQuery.data?.grants ?? [],
    publicGrantsPartial:
      facetsEnabled && Boolean(publicGrantsQuery.data?.nextPageToken),
  };
};

export { useRoleFacets, useRoleGrants };
