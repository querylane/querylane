import { expect, test } from "@rstest/core";
import { act, renderHook, waitFor } from "@testing-library/react";
import { UnexpectedResponseError } from "@/lib/rpc/unexpected-response";
import { InstanceService } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { createQueryWrapper } from "@/test/query-providers.test-utils";
import {
  registerRpcHandlers,
  respondToRpc,
  unaryRpc,
} from "../../../../quality/testing/connect.test-utils";
import { consumeObservedConsoleError } from "../../../../test.console-guard";
import { useListAllInstancesQuery } from "./list";
import { useDeleteInstanceMutation } from "./mutations";

const instanceName = "instances/retired";
const catalogUnavailable = "<html>Instance catalog unavailable</html>";

test("a failed refresh does not resurrect a deleted instance in a mounted list", async () => {
  const listMethod = InstanceService.method.listInstances;
  const deleteMethod = InstanceService.method.deleteInstance;
  const refresh = Promise.withResolvers<string>();
  const unavailableStatus = 503;

  registerRpcHandlers(
    unaryRpc(listMethod, () => ({
      instances: [{ displayName: "Retired instance", name: instanceName }],
    })),
    unaryRpc(deleteMethod, () => ({}))
  );

  const { queryClient, wrapper } = createQueryWrapper();

  const { result, unmount } = renderHook(
    () => ({
      deletion: useDeleteInstanceMutation(),
      list: useListAllInstancesQuery(),
    }),
    { wrapper }
  );

  try {
    await waitFor(() => {
      expect(
        result.current.list.data?.instances.map(({ name }) => name)
      ).toEqual([instanceName]);
    });

    registerRpcHandlers(
      respondToRpc(listMethod, (request) => {
        refresh.resolve(request.url);

        return new Response(catalogUnavailable, {
          headers: { "Content-Type": "text/html" },
          status: unavailableStatus,
        });
      })
    );

    await act(async () => {
      await result.current.deletion.mutateAsync({ name: instanceName });
    });

    const url = await refresh.promise;

    await waitFor(() => {
      expect(result.current.list.isFetching).toBe(false);
    });

    expect(result.current.list.data?.instances).toEqual([]);

    expect(
      consumeObservedConsoleError(
        (observedError) =>
          observedError instanceof UnexpectedResponseError &&
          observedError.info.kind === "server" &&
          observedError.info.status === unavailableStatus &&
          observedError.info.url === url &&
          observedError.info.bodySnippet === catalogUnavailable
      )
    ).toBe(true);
  } finally {
    unmount();

    await queryClient.cancelQueries();

    queryClient.clear();
  }
});
