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

export const roleGrantsForDatabaseQueryInput = ({
  databaseId,
  filter,
  instanceId,
  roleId,
}: {
  databaseId: string;
  filter?: string | undefined;
  instanceId: string;
  roleId: string;
}) =>
  ({
    database: buildDatabaseName(instanceId, databaseId),
    ...(isNonEmptyString(filter) ? { filter } : {}),
    orderBy: "schema_name asc, object_name asc, privilege asc",
    pageSize: 1000,
    parent: buildRoleName(instanceId, roleId),
  }) as const satisfies ListRoleGrantsInput;

export const useListRoleGrantsQuery = (
  input: ListRoleGrantsInput,
  options?: RoleQueryOptions
) =>
  useConnectQuery(listRoleGrants, input, {
    ...RESOURCE_QUERY_OPTIONS.roleGrants,
    ...options,
  });

export const publicGrantsForDatabaseQueryInput = ({
  databaseId,
  filter,
  instanceId,
}: {
  databaseId: string;
  filter?: string | undefined;
  instanceId: string;
}) =>
  ({
    ...(isNonEmptyString(filter) ? { filter } : {}),
    orderBy: "schema_name asc, object_name asc, privilege asc",
    pageSize: 1000,
    parent: buildDatabaseName(instanceId, databaseId),
  }) as const satisfies ListPublicGrantsInput;

export const useListPublicGrantsQuery = (
  input: ListPublicGrantsInput,
  options?: RoleQueryOptions
) =>
  useConnectQuery(listPublicGrants, input, {
    ...RESOURCE_QUERY_OPTIONS.publicGrants,
    ...options,
  });
