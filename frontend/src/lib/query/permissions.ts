import { isMessage } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import { createQueryOptions } from "@connectrpc/connect-query-core";
import type { QueryClient } from "@tanstack/react-query";
import { GetConsoleConfigResponseSchema } from "@/protogen/querylane/console/v1alpha1/console_pb";
import { getConsoleConfig } from "@/protogen/querylane/console/v1alpha1/console-ConsoleService_connectquery";

export const readGrantedPermissions = ({
  queryClient,
  transport,
}: {
  queryClient: QueryClient;
  transport: Transport;
}) => {
  const { queryKey } = createQueryOptions(getConsoleConfig, undefined, {
    transport,
  });

  const config = queryClient.getQueryState(queryKey);

  return config?.status === "success" &&
    isMessage(config.data, GetConsoleConfigResponseSchema)
    ? config.data.effectivePermissions
    : undefined;
};
