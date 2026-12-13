import type { MessageInitShape } from "@bufbuild/protobuf";
import { useQuery as useConnectQuery } from "@connectrpc/connect-query";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildDatabaseName, buildRoleName } from "@/lib/resources/names";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  listPublicGrants,
  listRoleGrants,
} from "@/protogen/querylane/console/v1alpha1/role-RoleService_connectquery";
import type { RoleQueryOptions } from "./query-options";

type ListRoleGrantsInput = MessageInitShape<(typeof listRoleGrants)["input"]>;

type ListPublicGrantsInput = MessageInitShape<
  (typeof listPublicGrants)["input"]
>;

export function roleGrantsForDatabaseQueryInput({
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
    orderBy: "schema_name asc, object_name asc, privilege asc",
    pageSize: 1000,
    parent: buildRoleName(instanceId, roleId),
  } as const satisfies ListRoleGrantsInput;
}

export function useListRoleGrantsQuery(
  input: ListRoleGrantsInput,
  options?: RoleQueryOptions
) {
  return useConnectQuery(listRoleGrants, input, {
    ...RESOURCE_QUERY_OPTIONS.roleGrants,
    ...options,
  });
}

export function publicGrantsForDatabaseQueryInput({
  databaseId,
  filter,
  instanceId,
}: {
  databaseId: string;
  filter?: string | undefined;
  instanceId: string;
}) {
  return {
    ...(isNonEmptyString(filter) ? { filter } : {}),
    orderBy: "schema_name asc, object_name asc, privilege asc",
    pageSize: 1000,
    parent: buildDatabaseName(instanceId, databaseId),
  } as const satisfies ListPublicGrantsInput;
}

export function useListPublicGrantsQuery(
  input: ListPublicGrantsInput,
  options?: RoleQueryOptions
) {
  return useConnectQuery(listPublicGrants, input, {
    ...RESOURCE_QUERY_OPTIONS.publicGrants,
    ...options,
  });
}
