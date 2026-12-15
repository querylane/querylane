import type { MessageInitShape } from "@bufbuild/protobuf";
import type { UseQueryOptions as ConnectUseQueryOptions } from "@connectrpc/connect-query";
import { useQuery as useConnectQuery } from "@connectrpc/connect-query";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { longRunningTransport } from "@/lib/rpc/transport";
import { explainQuery } from "@/protogen/querylane/console/v1alpha1/sql-SQLService_connectquery";

const useExplainQuery = (
  input?: MessageInitShape<(typeof explainQuery)["input"]>,
  options?: ConnectUseQueryOptions<(typeof explainQuery)["output"]>
) => {
  const parent = typeof input?.parent === "string" ? input.parent.trim() : "";

  const statement =
    typeof input?.statement === "string" ? input.statement.trim() : "";

  return useConnectQuery(explainQuery, input, {
    ...RESOURCE_QUERY_OPTIONS.explainPlan,
    ...options,
    enabled: Boolean(options?.enabled ?? true) && Boolean(parent && statement),
    transport: longRunningTransport,
  });
};

export { useExplainQuery };
