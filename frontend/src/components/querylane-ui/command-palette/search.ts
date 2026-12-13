"use client";

import { usePermissions } from "@/hooks/api/console";
import { useDatabaseCatalogSearchQuery } from "@/hooks/api/database/catalog/search";
import {
  rolesForInstanceQueryInput,
  useListRolesQuery,
} from "@/hooks/api/role/directory";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  MIN_SERVER_SUBSTRING_LENGTH,
  SERVER_FILTER_DEBOUNCE_MS,
} from "@/lib/domain/aip-filter";
import { buildRoleFilter } from "@/lib/domain/role-filter";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

const DEFAULT_DATABASE_OBJECT_LIMIT = 5;

const SEARCH_DATABASE_OBJECT_LIMIT = 10;

const SEARCH_ROLE_LIMIT = 5;

function matchesQuery(value: string, query: string) {
  return query.length === 0 || value.toLowerCase().includes(query);
}

function canRunCatalogSearch(query: string) {
  return query.length === 0 || query.length >= MIN_SERVER_SUBSTRING_LENGTH;
}

type CatalogObject = NonNullable<
  ReturnType<typeof useDatabaseCatalogSearchQuery>["data"]
>["objects"][number];

type PaletteRole = NonNullable<
  ReturnType<typeof useListRolesQuery>["data"]
>["roles"][number];

function selectDatabaseObjects({
  databaseLabel,
  enabled,
  objects,
  query,
}: {
  databaseLabel: string;
  enabled: boolean;
  objects: CatalogObject[];
  query: string;
}) {
  if (!enabled) {
    return [];
  }

  const limit = query
    ? SEARCH_DATABASE_OBJECT_LIMIT
    : DEFAULT_DATABASE_OBJECT_LIMIT;

  return objects
    .filter((object) =>
      matchesQuery(
        `${databaseLabel}.${object.schemaId}.${object.objectId}`,
        query
      )
    )
    .slice(0, limit);
}

function selectRoles(roles: PaletteRole[], query: string, enabled: boolean) {
  if (!(enabled && query)) {
    return [];
  }

  return roles
    .filter((role) => matchesQuery(role.roleName, query))
    .slice(0, SEARCH_ROLE_LIMIT);
}

function useCommandPaletteData({
  databaseId,
  databaseLabel,
  instanceId,
  normalizedQuery,
}: {
  databaseId: string;
  databaseLabel: string;
  instanceId: string;
  normalizedQuery: string;
}) {
  const { can } = usePermissions();
  const canReadCatalog = can(Permission.CATALOG_READ);
  const canReadRoles = can(Permission.ROLES_READ);
  const hasDatabaseScope = Boolean(instanceId && databaseId) && canReadCatalog;

  const serverQuery = useDebouncedValue(
    normalizedQuery,
    SERVER_FILTER_DEBOUNCE_MS
  );

  const catalogSearchCanRun = canRunCatalogSearch(serverQuery);

  const hasRoleSearch =
    canReadRoles && serverQuery.length >= MIN_SERVER_SUBSTRING_LENGTH;

  const catalogQuery = useDatabaseCatalogSearchQuery({
    databaseId,
    enabled: hasDatabaseScope,
    instanceId,
    query: serverQuery,
  });

  const roleFilter = buildRoleFilter({ query: serverQuery });

  const rolesQuery = useListRolesQuery(
    instanceId && typeof roleFilter === "string" && roleFilter.length > 0
      ? {
          ...rolesForInstanceQueryInput(instanceId),
          filter: roleFilter,
          pageSize: SEARCH_ROLE_LIMIT,
        }
      : undefined,
    { enabled: Boolean(instanceId && hasRoleSearch) }
  );

  return {
    can,
    catalogQuery,
    databaseObjects: selectDatabaseObjects({
      databaseLabel,
      enabled: canReadCatalog,
      objects: catalogQuery.data?.objects ?? [],
      query: normalizedQuery,
    }),
    hasCatalogFeedback: hasDatabaseScope && catalogSearchCanRun,
    hasRoleSearch,
    roles: selectRoles(
      rolesQuery.data?.roles ?? [],
      normalizedQuery,
      canReadRoles
    ),
    rolesQuery,
  };
}

export {
  type CatalogObject,
  matchesQuery,
  type PaletteRole,
  useCommandPaletteData,
};
