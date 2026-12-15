import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import { useTransport } from "@connectrpc/connect-query";
import { useQuery as useTanstackQuery } from "@tanstack/react-query";
import { DATABASE_LIST_READ_MASK } from "@/hooks/api/catalog-list-projection";
import { paginateAll } from "@/lib/paginate-all";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import {
  buildDatabaseName,
  buildInstanceName,
  buildRoleName,
} from "@/lib/resources/names";
import { parseResourceLeafId } from "@/lib/resources/parse";
import type { Database } from "@/protogen/querylane/console/v1alpha1/database_pb";
import { DatabaseService } from "@/protogen/querylane/console/v1alpha1/database_pb";
import type {
  ObjectGrant,
  OwnedObject,
  Role,
  RoleDefaultPrivilege,
} from "@/protogen/querylane/console/v1alpha1/role_pb";
import { RoleService } from "@/protogen/querylane/console/v1alpha1/role_pb";
import type { RoleQueryOptions } from "./query-options";

interface RoleAccessMapResource {
  databaseId: string;
  databaseName: string;
  defaultPrivileges: RoleDefaultPrivilege[];
  grants: ObjectGrant[];
  ownedObjects: OwnedObject[];
  roleId: string;
  roleName: string;
}

interface PublicAccessMapResource {
  databaseId: string;
  databaseName: string;
  grants: ObjectGrant[];
}

interface RoleAccessMapResourcesResult {
  budgetSkippedRequestCount: number;
  failedRequestCount: number;
  publicAccess: PublicAccessMapResource[];
  roleAccess: RoleAccessMapResource[];
  truncatedRequestCount: number;
}

interface PartialAccessResult<T> {
  failedRequestCount: number;
  truncatedRequestCount: number;
  value: T;
}

interface RoleDatabasePair {
  database: Database;
  role: Role;
}

const ACCESS_MAP_RESOURCE_CONCURRENCY = 2;

const ACCESS_MAP_REQUEST_BUDGET = 300;

const ACCESS_MAP_ROLE_FACET_REQUEST_COUNT = 3;

const mapWithConcurrency = async <T, Result>(
  items: T[],
  mapItem: (item: T) => Promise<Result>
) => {
  const results: Result[] = [];
  const entries = items.entries();

  const worker = async () => {
    const entry = entries.next();

    if (entry.done === true) {
      return;
    }

    const [index, item] = entry.value;

    results[index] = await mapItem(item);

    await worker();
  };

  await Promise.all(
    Array.from(
      { length: Math.min(ACCESS_MAP_RESOURCE_CONCURRENCY, items.length) },
      worker
    )
  );

  return results;
};

const takeRoleDatabasePairs = ({
  databases,
  limit,
  roles,
}: {
  databases: Database[];
  limit: number;
  roles: Role[];
}) => {
  const pairs: RoleDatabasePair[] = [];

  for (const role of roles) {
    for (const database of databases) {
      if (pairs.length === limit) {
        return pairs;
      }

      pairs.push({ database, role });
    }
  }

  return pairs;
};

const keepPartialAccess = async <Response extends { nextPageToken: string }, T>(
  request: Promise<Response>,
  selectItems: (response: Response) => T[]
) => {
  const [result] = await Promise.allSettled([request]);

  if (result.status === "fulfilled") {
    return {
      failedRequestCount: 0,
      truncatedRequestCount: result.value.nextPageToken ? 1 : 0,
      value: selectItems(result.value),
    } satisfies PartialAccessResult<T[]>;
  }

  return {
    failedRequestCount: 1,
    truncatedRequestCount: 0,
    value: [],
  } satisfies PartialAccessResult<T[]>;
};

const fetchRoleAccessMapResources = async (
  transport: Transport,
  input: { instanceId: string; roles: Role[] }
) => {
  const databaseClient = createClient(DatabaseService, transport);
  const roleClient = createClient(RoleService, transport);

  const databases = await paginateAll(
    async (pageToken) =>
      await databaseClient.listDatabases({
        readMask: DATABASE_LIST_READ_MASK,
        orderBy: "name asc",
        pageSize: 1000,
        pageToken: pageToken ?? "",
        parent: buildInstanceName(input.instanceId),
      }),
    (response) => response.databases
  );

  const userDatabases = databases.filter(
    (database) => !database.isSystemDatabase
  );

  const mapDatabases = userDatabases.length > 0 ? userDatabases : databases;

  const scheduledPublicRequestCount = Math.min(
    ACCESS_MAP_REQUEST_BUDGET,
    mapDatabases.length
  );

  const publicResults = await mapWithConcurrency(
    mapDatabases.slice(0, scheduledPublicRequestCount),
    async (database) => {
      const databaseId = databaseIdOf(database);

      const grants = await keepPartialAccess(
        roleClient.listPublicGrants({
          orderBy: "schema_name asc, object_name asc, privilege asc",
          pageSize: 1000,
          pageToken: "",
          parent: buildDatabaseName(input.instanceId, databaseId),
        }),
        (response) => response.grants
      );

      return {
        failedRequestCount: grants.failedRequestCount,
        truncatedRequestCount: grants.truncatedRequestCount,
        value: {
          databaseId,
          databaseName: databaseDisplayName(database),
          grants: grants.value,
        },
      };
    }
  );

  const roleDatabasePairCount = input.roles.length * mapDatabases.length;

  const remainingRequestBudget =
    ACCESS_MAP_REQUEST_BUDGET - scheduledPublicRequestCount;

  const scheduledRolePairCount = Math.min(
    roleDatabasePairCount,
    Math.floor(remainingRequestBudget / ACCESS_MAP_ROLE_FACET_REQUEST_COUNT)
  );

  const roleResults = await mapWithConcurrency(
    takeRoleDatabasePairs({
      databases: mapDatabases,
      limit: scheduledRolePairCount,
      roles: input.roles,
    }),
    async ({ database, role }) => {
      const roleId = roleResourceIdOf(role);
      const parent = buildRoleName(input.instanceId, roleId);
      const databaseId = databaseIdOf(database);
      const databaseName = databaseDisplayName(database);
      const databaseResource = buildDatabaseName(input.instanceId, databaseId);

      const [defaultPrivileges, grants, ownedObjects] = await Promise.all([
        keepPartialAccess(
          roleClient.listRoleDefaultPrivileges({
            database: databaseResource,
            orderBy:
              "creator_role_name asc, schema_name asc, object_type asc, privilege asc",
            pageSize: 1000,
            pageToken: "",
            parent,
          }),
          (response) => response.defaultPrivileges
        ),
        keepPartialAccess(
          roleClient.listRoleGrants({
            database: databaseResource,
            orderBy: "schema_name asc, object_name asc, privilege asc",
            pageSize: 1000,
            pageToken: "",
            parent,
          }),
          (response) => response.grants
        ),
        keepPartialAccess(
          roleClient.listRoleOwnedObjects({
            database: databaseResource,
            orderBy: "schema_name asc, object_name asc",
            pageSize: 1000,
            pageToken: "",
            parent,
          }),
          (response) => response.ownedObjects
        ),
      ]);

      return {
        failedRequestCount:
          defaultPrivileges.failedRequestCount +
          grants.failedRequestCount +
          ownedObjects.failedRequestCount,
        truncatedRequestCount:
          defaultPrivileges.truncatedRequestCount +
          grants.truncatedRequestCount +
          ownedObjects.truncatedRequestCount,
        value: {
          databaseId,
          databaseName,
          defaultPrivileges: defaultPrivileges.value,
          grants: grants.value,
          ownedObjects: ownedObjects.value,
          roleId,
          roleName: role.roleName,
        },
      };
    }
  );

  return {
    budgetSkippedRequestCount:
      mapDatabases.length -
      scheduledPublicRequestCount +
      (roleDatabasePairCount - scheduledRolePairCount) *
        ACCESS_MAP_ROLE_FACET_REQUEST_COUNT,
    failedRequestCount: [...publicResults, ...roleResults].reduce(
      (total, result) => total + result.failedRequestCount,
      0
    ),
    publicAccess: publicResults.map((result) => result.value),
    roleAccess: roleResults.map((result) => result.value),
    truncatedRequestCount: [...publicResults, ...roleResults].reduce(
      (total, result) => total + result.truncatedRequestCount,
      0
    ),
  } satisfies RoleAccessMapResourcesResult;
};

const databaseIdOf = (database: Database) =>
  parseResourceLeafId(database.name) || database.displayName || database.name;

const databaseDisplayName = (database: Database) =>
  database.displayName || databaseIdOf(database);

const roleResourceIdOf = (role: Role) =>
  parseResourceLeafId(role.name) || role.roleName;

const useRolesAccessMapResourcesQuery = (
  input: { instanceId: string; roles: Role[] },
  options?: RoleQueryOptions
) => {
  const transport = useTransport();
  const roleKey = input.roles.map((role) => role.name).join("|");

  return useTanstackQuery({
    enabled: options?.enabled ?? true,
    queryFn: async () => await fetchRoleAccessMapResources(transport, input),
    queryKey: [
      "console",
      "roles-access-map-resources",
      input.instanceId,
      roleKey,
    ] as const,
    ...RESOURCE_QUERY_OPTIONS.roleGrants,
    ...(options?.refetchOnWindowFocus === undefined
      ? {}
      : { refetchOnWindowFocus: options.refetchOnWindowFocus }),
  });
};

export {
  type PublicAccessMapResource,
  type RoleAccessMapResource,
  type RoleAccessMapResourcesResult,
  useRolesAccessMapResourcesQuery,
};
