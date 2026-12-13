import type { MessageInitShape } from "@bufbuild/protobuf";
import { useQuery as useConnectQuery } from "@connectrpc/connect-query";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildDatabaseName, buildRoleName } from "@/lib/resources/names";
import { listRoleDefaultPrivileges } from "@/protogen/querylane/console/v1alpha1/role-RoleService_connectquery";
import type { RoleQueryOptions } from "./query-options";

type ListRoleDefaultPrivilegesInput = MessageInitShape<
  (typeof listRoleDefaultPrivileges)["input"]
>;

export function roleDefaultPrivilegesForDatabaseQueryInput({
  databaseId,
  instanceId,
  roleId,
}: {
  databaseId: string;
  instanceId: string;
  roleId: string;
}) {
  return {
    database: buildDatabaseName(instanceId, databaseId),
    orderBy:
      "creator_role_name asc, schema_name asc, object_type asc, privilege asc",
    pageSize: 1000,
    parent: buildRoleName(instanceId, roleId),
  } as const satisfies ListRoleDefaultPrivilegesInput;
}

export function useListRoleDefaultPrivilegesQuery(
  input: ListRoleDefaultPrivilegesInput,
  options?: RoleQueryOptions
) {
  return useConnectQuery(listRoleDefaultPrivileges, input, {
    ...RESOURCE_QUERY_OPTIONS.roleDefaultPrivileges,
    ...options,
  });
}
