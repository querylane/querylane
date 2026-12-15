import type { useTransport } from "@connectrpc/connect-query";
import type { useQueryClient } from "@tanstack/react-query";
import type { useNavigate } from "@tanstack/react-router";
import {
  buildCreateInstanceRequest,
  buildTestConnectionRequest,
} from "@/features/new-instance/requests";
import type {
  CreateInstanceFormState,
  InlineNotice,
} from "@/features/new-instance/workflow";
import {
  databasesForInstanceQueryInput,
  listAllDatabasesQueryOptions,
} from "@/hooks/api/database/list";
import type {
  useCreateInstanceMutation,
  useTestInstanceConnectionMutation,
} from "@/hooks/api/instance/mutations";
import { logger } from "@/lib/diagnostics";
import { resolveCreateInstanceSuccessTarget } from "@/lib/instance/create-navigation";
import { readGrantedPermissions } from "@/lib/query/permissions";
import { parseResourceLeafId } from "@/lib/resources/parse";
import { isNavigationCancellationError } from "@/lib/routes/navigation-errors";
import { isNonEmptyString } from "@/lib/value-guards";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

const CREATE_INSTANCE_DISCOVERY_GRACE_MS = 50;

const successOutcome = (notice: InlineNotice | null) =>
  ({ ok: true, notice }) as const;

const errorOutcome = (error: unknown) => ({ ok: false, error }) as const;

const testInstanceConnection = async ({
  formState,
  mutateAsync,
}: {
  formState: CreateInstanceFormState;
  mutateAsync: ReturnType<
    typeof useTestInstanceConnectionMutation
  >["mutateAsync"];
}) => {
  try {
    await mutateAsync(buildTestConnectionRequest(formState));

    return successOutcome({
      message: "Connection successful.",
      variant: "success",
    });
  } catch (error) {
    return errorOutcome(error);
  }
};

const nonBlockingErrorPayload = (error: unknown) => {
  if (error instanceof Error) {
    return {
      message: error.message,
      name: error.name,
    };
  }

  return {
    message: String(error),
    name: typeof error,
  };
};

const logCreateInstanceNonBlockingFailure = (
  step: "list-databases" | "navigate",
  error: unknown
) => {
  logger.warn("Non-blocking create instance follow-up failed", {
    error: nonBlockingErrorPayload(error),
    step,
  });
};

const fetchCreatedInstanceDatabases = async ({
  instanceId,
  queryClient,
  transport,
}: {
  instanceId: string | undefined;
  queryClient: ReturnType<typeof useQueryClient>;
  transport: ReturnType<typeof useTransport>;
}) => {
  if (!isNonEmptyString(instanceId)) {
    return [];
  }

  try {
    const response = await queryClient.query({
      ...listAllDatabasesQueryOptions({
        input: databasesForInstanceQueryInput(instanceId),
        transport,
      }),
      staleTime: 0,
    });

    return response.databases;
  } catch (error) {
    logCreateInstanceNonBlockingFailure("list-databases", error);

    return [];
  }
};

const settleImmediate = async <T>(promise: Promise<T>, fallback: T) => {
  const deadline = Promise.withResolvers<T>();

  const timer = setTimeout(() => {
    deadline.resolve(fallback);
  }, CREATE_INSTANCE_DISCOVERY_GRACE_MS);

  try {
    return await Promise.race([promise, deadline.promise]);
  } finally {
    clearTimeout(timer);
  }
};

const navigateAfterCreate = async ({
  navigate,
  target,
}: {
  navigate: ReturnType<typeof useNavigate>;
  target: ReturnType<typeof resolveCreateInstanceSuccessTarget>;
}) => {
  try {
    await navigate({
      ...target,
      search: {},
    });

    return null;
  } catch (error) {
    if (isNavigationCancellationError(error)) {
      logger.debug("Create instance success navigation was cancelled", {
        error: nonBlockingErrorPayload(error),
      });

      return null;
    }

    logCreateInstanceNonBlockingFailure("navigate", error);

    return {
      message:
        "Instance created, but Querylane could not open it automatically. Use the instance list to open it.",
      variant: "error",
    } satisfies InlineNotice | null;
  }
};

const createInstanceAndNavigate = async ({
  formState,
  mutateAsync,
  navigate,
  queryClient,
  transport,
}: {
  formState: CreateInstanceFormState;
  mutateAsync: ReturnType<typeof useCreateInstanceMutation>["mutateAsync"];
  navigate: ReturnType<typeof useNavigate>;
  queryClient: ReturnType<typeof useQueryClient>;
  transport: ReturnType<typeof useTransport>;
}) => {
  try {
    const response = await mutateAsync(
      buildCreateInstanceRequest(formState, false)
    );

    const grants = readGrantedPermissions({ queryClient, transport });

    if (!grants) {
      return successOutcome({
        message:
          "Instance created. Querylane could not verify access to its details.",
        variant: "success",
      });
    }

    const canDiscover = grants.includes(Permission.CATALOG_READ);

    if (!(canDiscover || grants.includes(Permission.INSTANCES_READ))) {
      return successOutcome({
        message:
          "Instance created. Viewing instances isn't included in your access.",
        variant: "success",
      });
    }

    const fallbackDatabases = [{ name: formState.database }];

    const databases = canDiscover
      ? await settleImmediate(
          fetchCreatedInstanceDatabases({
            instanceId: parseResourceLeafId(response.instance?.name ?? ""),
            queryClient,
            transport,
          }),
          fallbackDatabases
        )
      : [];

    return successOutcome(
      await navigateAfterCreate({
        navigate,
        target: resolveCreateInstanceSuccessTarget({
          createdInstanceName: response.instance?.name,
          databases,
          preferredDatabaseId: formState.database,
        }),
      })
    );
  } catch (error) {
    return errorOutcome(error);
  }
};

export { createInstanceAndNavigate, testInstanceConnection };
