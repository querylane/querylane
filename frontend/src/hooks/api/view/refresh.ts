import { createClient } from "@connectrpc/connect";
import { useTransport } from "@connectrpc/connect-query";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { RefreshMaterializedViewMode } from "@/protogen/querylane/console/v1alpha1/view_pb";
import { ViewService } from "@/protogen/querylane/console/v1alpha1/view_pb";

const queryKeyContainsResourceName: (value: unknown, name: string) => boolean =
  (value, name) => {
    if (value === name) {
      return true;
    }

    if (Array.isArray(value)) {
      return value.some((item) => queryKeyContainsResourceName(item, name));
    }

    if (typeof value === "object" && value !== null) {
      return Object.values(value).some((item) =>
        queryKeyContainsResourceName(item, name)
      );
    }

    return false;
  };

interface RefreshMaterializedViewInput {
  mode: RefreshMaterializedViewMode;
  name: string;
  signal: AbortSignal;
}

export const useRefreshMaterializedViewMutation = () => {
  const queryClient = useQueryClient();
  const transport = useTransport();
  const client = createClient(ViewService, transport);

  return useMutation({
    mutationFn: async ({ mode, name, signal }: RefreshMaterializedViewInput) =>
      await client.refreshMaterializedView({ mode, name }, { signal }),
    onSuccess: async (_response, input) => {
      await queryClient.invalidateQueries({
        predicate: (query) =>
          queryKeyContainsResourceName(query.queryKey, input.name),
      });
    },
  });
};
