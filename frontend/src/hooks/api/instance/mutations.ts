import {
  type UseMutationOptions,
  useMutation,
  useTransport,
} from "@connectrpc/connect-query";
import { useQueryClient } from "@tanstack/react-query";
import { buildInstanceName } from "@/lib/resources/names";
import { isNonEmptyString } from "@/lib/value-guards";
import type { Instance } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import {
  createInstance,
  deleteInstance,
  testInstanceConnection,
  updateInstance,
} from "@/protogen/querylane/console/v1alpha1/instance-InstanceService_connectquery";
import { runInstanceMutationCacheFollowUp } from "./cache";

function orderInstancesByDisplayName(first: Instance, second: Instance) {
  return (
    first.displayName.localeCompare(second.displayName) ||
    first.name.localeCompare(second.name)
  );
}

function upsertInstance(instances: Instance[], instance: Instance) {
  return [
    ...instances.filter((item) => item.name !== instance.name),
    instance,
  ].toSorted(orderInstancesByDisplayName);
}

export function useCreateInstanceMutation(
  options?: UseMutationOptions<
    (typeof createInstance)["input"],
    (typeof createInstance)["output"]
  >
) {
  const contextTransport = useTransport();
  const queryClient = useQueryClient();
  const transport = options?.transport ?? contextTransport;

  return useMutation(createInstance, {
    ...options,
    onSuccess: async (data, variables, ...context) => {
      const createdInstance = data.instance;

      runInstanceMutationCacheFollowUp({
        instanceName:
          (createdInstance?.name ?? "") ||
          (isNonEmptyString(variables.instanceId)
            ? buildInstanceName(variables.instanceId)
            : ""),
        queryClient,
        transport,
        updateInstances: createdInstance
          ? (instances) => upsertInstance(instances, createdInstance)
          : undefined,
      });

      await options?.onSuccess?.(data, variables, ...context);
    },
    transport,
  });
}

export function useTestInstanceConnectionMutation(
  options?: UseMutationOptions<
    (typeof testInstanceConnection)["input"],
    (typeof testInstanceConnection)["output"]
  >
) {
  return useMutation(testInstanceConnection, options);
}

export function useUpdateInstanceMutation(
  options?: UseMutationOptions<
    (typeof updateInstance)["input"],
    (typeof updateInstance)["output"]
  >
) {
  const contextTransport = useTransport();
  const queryClient = useQueryClient();
  const transport = options?.transport ?? contextTransport;

  return useMutation(updateInstance, {
    ...options,
    onSuccess: async (data, variables, ...context) => {
      const updatedInstance = data.instance;

      runInstanceMutationCacheFollowUp({
        instanceName: isNonEmptyString(updatedInstance?.name)
          ? updatedInstance.name
          : (variables.instance?.name ?? ""),
        queryClient,
        transport,
        updateInstances: updatedInstance
          ? (instances) => upsertInstance(instances, updatedInstance)
          : undefined,
      });

      await options?.onSuccess?.(data, variables, ...context);
    },
    transport,
  });
}

export function useDeleteInstanceMutation(
  options?: UseMutationOptions<
    (typeof deleteInstance)["input"],
    (typeof deleteInstance)["output"]
  >
) {
  const contextTransport = useTransport();
  const queryClient = useQueryClient();
  const transport = options?.transport ?? contextTransport;

  return useMutation(deleteInstance, {
    ...options,
    onSuccess: async (data, variables, ...context) => {
      runInstanceMutationCacheFollowUp({
        instanceName: variables.name ?? "",
        queryClient,
        transport,
        updateInstances: isNonEmptyString(variables.name)
          ? (instances) =>
              instances.filter((instance) => instance.name !== variables.name)
          : undefined,
      });

      await options?.onSuccess?.(data, variables, ...context);
    },
    transport,
  });
}
