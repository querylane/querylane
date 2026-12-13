import type { MessageInitShape } from "@bufbuild/protobuf";
import { createQueryOptions } from "@connectrpc/connect-query";
import { expect, test } from "@rstest/core";
import { act, renderHook, waitFor } from "@testing-library/react";
import { transport } from "@/lib/rpc/transport";
import { UnexpectedResponseError } from "@/lib/rpc/unexpected-response";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import {
  ConsoleService,
  type GetConsoleConfigResponseSchema,
} from "@/protogen/querylane/console/v1alpha1/console_pb";
import { createQueryWrapper } from "@/test/query-providers.test-utils";
import {
  registerRpcHandlers,
  respondToRpc,
  unaryRpc,
} from "../../../quality/testing/connect.test-utils";
import { consumeObservedConsoleError } from "../../../test.console-guard";
import { usePermissions } from "./console";

test("permissions fail closed until granted and after a failed refresh with cached grants", async () => {
  const method = ConsoleService.method.getConsoleConfig;
  const { queryKey } = createQueryOptions(method, undefined, { transport });

  const config =
    Promise.withResolvers<
      MessageInitShape<typeof GetConsoleConfigResponseSchema>
    >();

  registerRpcHandlers(unaryRpc(method, () => config.promise));

  const { queryClient, wrapper } = createQueryWrapper();
  const { result, unmount } = renderHook(usePermissions, { wrapper });

  try {
    expect(result.current.isLoaded).toBe(false);
    expect(result.current.can(Permission.SQL_QUERY)).toBe(false);

    config.resolve({ effectivePermissions: [Permission.SQL_QUERY] });

    await waitFor(() => {
      expect(result.current.can(Permission.SQL_QUERY)).toBe(true);
    });

    expect(result.current.isLoaded).toBe(true);
    expect(result.current.can(Permission.INSTANCES_UPDATE)).toBe(false);

    const unavailableStatus = 503;
    const unavailablePage = "<html>Console config unavailable</html>";

    registerRpcHandlers(
      respondToRpc(
        method,
        () =>
          new Response(unavailablePage, {
            headers: { "Content-Type": "text/html" },
            status: unavailableStatus,
          })
      )
    );

    await act(async () => {
      await queryClient.refetchQueries({ queryKey });
    });

    await waitFor(() => {
      expect(result.current.can(Permission.SQL_QUERY)).toBe(false);
    });

    expect(result.current.isLoaded).toBe(true);
    expect(queryClient.getQueryState(queryKey)?.status).toBe("error");

    expect(queryClient.getQueryData(queryKey)).toMatchObject({
      effectivePermissions: [Permission.SQL_QUERY],
    });

    expect(
      consumeObservedConsoleError(
        (error) =>
          error instanceof UnexpectedResponseError &&
          error.info.status === unavailableStatus &&
          error.info.bodySnippet === unavailablePage
      )
    ).toBe(true);
  } finally {
    config.resolve({});

    unmount();

    await queryClient.cancelQueries();

    queryClient.clear();
  }
});
