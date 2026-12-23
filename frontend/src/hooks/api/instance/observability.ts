import type { MessageInitShape } from "@bufbuild/protobuf";
import type { UseQueryOptions as ConnectUseQueryOptions } from "@connectrpc/connect-query";
import { useQuery as useConnectQuery } from "@connectrpc/connect-query";
import type { SkipToken } from "@connectrpc/connect-query-core";
import {
  checkInstanceActivity,
  checkInstanceHealth,
  getInstanceOverview,
} from "@/protogen/querylane/console/v1alpha1/instance-InstanceService_connectquery";

export const useGetInstanceOverviewQuery = (
  input?: MessageInitShape<(typeof getInstanceOverview)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof getInstanceOverview)["output"]>
) => useConnectQuery(getInstanceOverview, input, options);

export const useCheckInstanceHealthQuery = (
  input?: MessageInitShape<(typeof checkInstanceHealth)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof checkInstanceHealth)["output"]>
) => useConnectQuery(checkInstanceHealth, input, options);

export const useCheckInstanceActivityQuery = (
  input?: MessageInitShape<(typeof checkInstanceActivity)["input"]> | SkipToken,
  options?: ConnectUseQueryOptions<(typeof checkInstanceActivity)["output"]>
) => useConnectQuery(checkInstanceActivity, input, options);
