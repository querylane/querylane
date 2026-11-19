import type { MessageInitShape } from "@bufbuild/protobuf";
import { type UseQueryOptions, useQuery } from "@connectrpc/connect-query";
import type { SkipToken } from "@connectrpc/connect-query-core";
import { STATIC_QUERY_OPTIONS } from "@/lib/query-policy";
import type { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import { InstanceManagementMode } from "@/protogen/querylane/console/v1alpha1/console_pb";
import { getConsoleConfig } from "@/protogen/querylane/console/v1alpha1/console-ConsoleService_connectquery";

const CONSOLE_CONFIG_STATIC_QUERY_OPTIONS = STATIC_QUERY_OPTIONS;

function useGetConsoleConfigQuery(
  input?: MessageInitShape<(typeof getConsoleConfig)["input"]> | SkipToken,
  options?: UseQueryOptions<(typeof getConsoleConfig)["output"]>
) {
  return useQuery(getConsoleConfig, input, options);
}

function useConsoleConfigStatus() {
  const { data, isFetching } = useGetConsoleConfigQuery(
    undefined,
    CONSOLE_CONFIG_STATIC_QUERY_OPTIONS
  );
  const mode =
    data?.instanceManagementMode ?? InstanceManagementMode.UNSPECIFIED;
  return {
    configFilePath: data?.configFilePath ?? "",
    isConfigManaged: mode === InstanceManagementMode.CONFIG,
    isLoaded: data !== undefined || (!isFetching && data === undefined),
    mode,
  } satisfies {
    configFilePath: string;
    isConfigManaged: boolean;
    isLoaded: boolean;
    mode: InstanceManagementMode;
  };
}

/**
 * Returns true when instances are defined in the server configuration file
 * and cannot be created, updated, or deleted via the API.
 * Returns false while the console config is still loading.
 */
function useConfigManagedInstancesStatus() {
  const { isConfigManaged, isLoaded } = useConsoleConfigStatus();
  return { isConfigManaged, isLoaded } satisfies {
    isConfigManaged: boolean;
    isLoaded: boolean;
  };
}

function useIsConfigManagedInstances() {
  return useConfigManagedInstancesStatus().isConfigManaged;
}

// Only global grants are advertised today. The server checks every request.
function usePermissions() {
  const query = useGetConsoleConfigQuery(
    undefined,
    CONSOLE_CONFIG_STATIC_QUERY_OPTIONS
  );
  const permissions = query.data?.effectivePermissions;
  const publicDemo = query.data?.publicDemo === true;
  const can = (permission: Permission) =>
    query.isSuccess && permissions?.includes(permission) === true;
  return {
    can,
    isLoaded: query.isSuccess || query.isError,
    publicDemo,
    /**
     * Why `feature` is unavailable, or undefined when `permission` is granted.
     * `feature` is a sentence subject such as "Exporting results".
     */
    unavailableReason: (
      permission: Permission,
      feature: string
    ): string | undefined => {
      // Unknown until the console config arrives: no reason yet, so nothing
      // flashes as disabled while permissions load.
      if (!query.isSuccess || can(permission)) {
        return undefined;
      }
      return publicDemo
        ? `${feature} is disabled on this public demo.`
        : `${feature} isn't included in your access.`;
    },
    workbenchRowLimit: query.data?.workbenchRowLimit,
    workbenchTimeoutMillis: query.data?.workbenchTimeoutMillis,
  };
}

export {
  CONSOLE_CONFIG_STATIC_QUERY_OPTIONS,
  useConfigManagedInstancesStatus,
  useConsoleConfigStatus,
  useGetConsoleConfigQuery,
  useIsConfigManagedInstances,
  usePermissions,
};
