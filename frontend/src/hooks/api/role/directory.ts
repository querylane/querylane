import { create, type MessageInitShape } from "@bufbuild/protobuf";
import { createClient, type Transport } from "@connectrpc/connect";
import {
  useQuery as useConnectQuery,
  useTransport,
} from "@connectrpc/connect-query";
import {
  queryOptions,
  useQuery as useTanstackQuery,
} from "@tanstack/react-query";
import { paginateUpTo } from "@/lib/paginate-all";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildInstanceName } from "@/lib/resources/names";
import { createConnectListAllQueryKey } from "@/lib/rpc/query-key";
import {
  ListRolesResponseSchema,
  RoleService,
} from "@/protogen/querylane/console/v1alpha1/role_pb";
import { listRoles } from "@/protogen/querylane/console/v1alpha1/role-RoleService_connectquery";
import type { RoleQueryOptions } from "./query-options";

const ROLE_SUMMARY_ROW_CAP = 5000;

async function fetchAllRoles(
  transport: Transport,
  input?: MessageInitShape<(typeof listRoles)["input"]>
) {
  const client = createClient(RoleService, transport);

  const result = await paginateUpTo(
    ROLE_SUMMARY_ROW_CAP,
    async (pageToken) =>
      await client.listRoles({
        ...input,
        pageToken: pageToken ?? "",
      }),
    (response) => response.roles
  );

  return create(ListRolesResponseSchema, {
    nextPageToken: result.truncated
      ? (result.lastResponse?.nextPageToken ?? "")
      : "",
    roles: result.items,
  });
}

export function rolesForInstanceQueryInput(instanceId: string) {
  return {
    orderBy: "name asc",
    pageSize: 1000,
    parent: buildInstanceName(instanceId),
  } as const satisfies MessageInitShape<(typeof listRoles)["input"]>;
}

export function listAllRolesQueryOptions({
  input,
  transport,
}: {
  input?: MessageInitShape<(typeof listRoles)["input"]>;
  transport: Transport;
}) {
  return queryOptions({
    queryFn: () => fetchAllRoles(transport, input),
    queryKey: createConnectListAllQueryKey({
      input,
      method: listRoles,
      transport,
    }),
    ...RESOURCE_QUERY_OPTIONS.roleList,
  });
}

export function useListAllRolesQuery(
  input?: MessageInitShape<(typeof listRoles)["input"]>,
  options?: RoleQueryOptions
) {
  const transport = useTransport();

  return useTanstackQuery({
    ...listAllRolesQueryOptions({
      ...(input === undefined ? {} : { input }),
      transport,
    }),
    enabled: options?.enabled ?? true,
    ...(options?.refetchOnWindowFocus === undefined
      ? {}
      : { refetchOnWindowFocus: options.refetchOnWindowFocus }),
  });
}

export function useListRolesQuery(
  input?: MessageInitShape<(typeof listRoles)["input"]>,
  options?: RoleQueryOptions
) {
  return useConnectQuery(listRoles, input, {
    ...RESOURCE_QUERY_OPTIONS.roleList,
    ...options,
  });
}
