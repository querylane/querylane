import type { MessageInitShape } from "@bufbuild/protobuf";
import {
  type UseQueryOptions as ConnectUseQueryOptions,
  useQuery as useConnectQuery,
} from "@connectrpc/connect-query";
import type { SkipToken } from "@connectrpc/connect-query-core";
import {
  checkInstanceActivity,
  checkInstanceHealth,
  getInstanceOverview,
} from "@/protogen/querylane/console/v1alpha1/instance-InstanceService_connectquery";

export function useGetInstanceOverviewQuery(
  input?: MessageInitShape<(typeof getInstanceOverview)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof getInstanceOverview)["output"]>
) {
  return useConnectQuery(getInstanceOverview, input, options);
}

export function useCheckInstanceHealthQuery(
  input?: MessageInitShape<(typeof checkInstanceHealth)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof checkInstanceHealth)["output"]>
) {
  return useConnectQuery(checkInstanceHealth, input, options);
}

export function useCheckInstanceActivityQuery(
  input?: MessageInitShape<(typeof checkInstanceActivity)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof checkInstanceActivity)["output"]>
) {
  return useConnectQuery(checkInstanceActivity, input, options);
}
