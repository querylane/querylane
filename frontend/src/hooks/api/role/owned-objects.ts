import type { MessageInitShape } from "@bufbuild/protobuf";
import { useQuery as useConnectQuery } from "@connectrpc/connect-query";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildDatabaseName, buildRoleName } from "@/lib/resources/names";
import { isNonEmptyString } from "@/lib/value-guards";
import { listRoleOwnedObjects } from "@/protogen/querylane/console/v1alpha1/role-RoleService_connectquery";
import type { RoleQueryOptions } from "./query-options";

type ListRoleOwnedObjectsInput = MessageInitShape<
  (typeof listRoleOwnedObjects)["input"]
>;

export function roleOwnedObjectsForDatabaseQueryInput({
  databaseId,
  filter,
  instanceId,
  roleId,
}: {
  databaseId: string;
  filter?: string | undefined;
  instanceId: string;
  roleId: string;
}) {
  return {
    database: buildDatabaseName(instanceId, databaseId),
    ...(isNonEmptyString(filter) ? { filter } : {}),
    orderBy: "schema_name asc, object_name asc",
    pageSize: 1000,
    parent: buildRoleName(instanceId, roleId),
  } as const satisfies ListRoleOwnedObjectsInput;
}

export function useListRoleOwnedObjectsQuery(
  input: ListRoleOwnedObjectsInput,
  options?: RoleQueryOptions
) {
  return useConnectQuery(listRoleOwnedObjects, input, {
    ...RESOURCE_QUERY_OPTIONS.roleOwnedObjects,
    ...options,
  });
}
