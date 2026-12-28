import type { MessageInitShape } from "@bufbuild/protobuf";
import type { UseQueryOptions } from "@connectrpc/connect-query";
import { useQuery } from "@connectrpc/connect-query";
import type { SkipToken } from "@connectrpc/connect-query-core";
import { STATIC_QUERY_OPTIONS } from "@/lib/query/policy";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import { InstanceManagementMode } from "@/protogen/querylane/console/v1alpha1/console_pb";
import { getConsoleConfig } from "@/protogen/querylane/console/v1alpha1/console-ConsoleService_connectquery";

const CONSOLE_CONFIG_STATIC_QUERY_OPTIONS = STATIC_QUERY_OPTIONS;

const useGetConsoleConfigQuery = (
  input?: MessageInitShape<(typeof getConsoleConfig)["input"]> | SkipToken,
  options?: UseQueryOptions<(typeof getConsoleConfig)["output"]>
) => useQuery(getConsoleConfig, input, options);

const useConsoleConfigStatus = () => {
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
};

/**
 * Returns true when instances are defined in the server configuration file
 * and cannot be created, updated, or deleted via the API.
 * Returns false while the console config is still loading.
 */
const useConfigManagedInstancesStatus = () => {
  const { isConfigManaged, isLoaded } = useConsoleConfigStatus();

  return { isConfigManaged, isLoaded } satisfies {
    isConfigManaged: boolean;
    isLoaded: boolean;
  };
};

const useIsConfigManagedInstances = () =>
  useConfigManagedInstancesStatus().isConfigManaged;

const registrationRequirements = [
  { feature: "Adding instances", permission: Permission.INSTANCES_CREATE },
  {
    feature: "Testing instance connections",
    permission: Permission.INSTANCES_TEST,
  },
];

const usePermissions = () => {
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
    registrationDenied: registrationRequirements.find(
      ({ permission }) => !can(permission)
    ),
    publicDemo,

    unavailableReason: (permission: Permission, feature: string) => {
      if (!query.isSuccess) {
        return query.isPending
          ? "Checking access…"
          : "Could not verify access.";
      }

      const denied = !can(permission);

      if (denied && publicDemo) {
        return `${feature} is disabled on this public demo.`;
      }

      return denied ? `${feature} isn't included in your access.` : undefined;
    },
    workbenchRowLimit: query.data?.workbenchRowLimit,
    workbenchTimeoutMillis: query.data?.workbenchTimeoutMillis,
  };
};

export {
  CONSOLE_CONFIG_STATIC_QUERY_OPTIONS,
  useConfigManagedInstancesStatus,
  useConsoleConfigStatus,
  useGetConsoleConfigQuery,
  useIsConfigManagedInstances,
  usePermissions,
};
