import type { MessageInitShape } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import {
  type UseQueryOptions as ConnectUseQueryOptions,
  useQuery as useConnectQuery,
} from "@connectrpc/connect-query";
import type { SkipToken } from "@connectrpc/connect-query-core";
import { createQueryOptions } from "@connectrpc/connect-query-core";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import { buildInstanceName } from "@/lib/resources/names";
import { getInstance } from "@/protogen/querylane/console/v1alpha1/instance-InstanceService_connectquery";

export function selectedInstanceQueryOptions({
  instanceId,
  transport,
}: {
  instanceId: string;
  transport: Transport;
}) {
  return {
    ...createQueryOptions(
      getInstance,
      { name: buildInstanceName(instanceId) },
      { transport }
    ),
    ...RESOURCE_QUERY_OPTIONS.instanceDetail,
  };
}

export function useGetInstanceQuery(
  input?: MessageInitShape<(typeof getInstance)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof getInstance)["output"]>
) {
  return useConnectQuery(getInstance, input, {
    ...RESOURCE_QUERY_OPTIONS.instanceDetail,
    ...options,
  });
}
