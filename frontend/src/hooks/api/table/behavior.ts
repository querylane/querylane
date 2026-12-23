import type { MessageInitShape } from "@bufbuild/protobuf";
import type { UseQueryOptions as ConnectUseQueryOptions } from "@connectrpc/connect-query";
import { useQuery as useConnectQuery } from "@connectrpc/connect-query";
import type { SkipToken } from "@connectrpc/connect-query-core";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import {
  listTablePolicies,
  listTableTriggers,
} from "@/protogen/querylane/console/v1alpha1/table-TableService_connectquery";

export const useListTablePoliciesQuery = (
  input?: MessageInitShape<(typeof listTablePolicies)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof listTablePolicies)["output"]>
) =>
  useConnectQuery(listTablePolicies, input, {
    ...RESOURCE_QUERY_OPTIONS.tableMetadata,
    ...options,
  });

export const useListTableTriggersQuery = (
  input?: MessageInitShape<(typeof listTableTriggers)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof listTableTriggers)["output"]>
) =>
  useConnectQuery(listTableTriggers, input, {
    ...RESOURCE_QUERY_OPTIONS.tableMetadata,
    ...options,
  });
