import type { MessageInitShape } from "@bufbuild/protobuf";
import { createQueryOptions } from "@connectrpc/connect-query";
import { expect, test } from "@rstest/core";
import { act, renderHook, waitFor } from "@testing-library/react";
import { selectedDatabaseQueryOptions } from "@/hooks/api/database/detail";
import {
  databaseRouteDataQueries,
  prefetchRouteData,
} from "@/lib/routes/data-prefetch";
import { transport } from "@/lib/rpc/transport";
import { UnexpectedResponseError } from "@/lib/rpc/unexpected-response";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import type { GetConsoleConfigResponseSchema } from "@/protogen/querylane/console/v1alpha1/console_pb";
import { ConsoleService } from "@/protogen/querylane/console/v1alpha1/console_pb";
import { DatabaseService } from "@/protogen/querylane/console/v1alpha1/database_pb";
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

  registerRpcHandlers(
    unaryRpc(method, async () => await config.promise),
    unaryRpc(DatabaseService.method.getDatabase, ({ name }) => ({
      database: { name },
    }))
  );

  const { queryClient, wrapper } = createQueryWrapper();
  const { result, unmount } = renderHook(usePermissions, { wrapper });

  const prefetch = (databaseId: string) => {
    const scope = { databaseId, instanceId: "production", transport };

    prefetchRouteData(
      { queryClient, transport },
      databaseRouteDataQueries(scope)
    );

    return selectedDatabaseQueryOptions(scope).queryKey;
  };

  const effectivePermissions = [Permission.SQL_QUERY, Permission.CATALOG_READ];

  const reason = () =>
    result.current.unavailableReason(Permission.SQL_QUERY, "Running SQL");

  try {
    expect(result.current.isLoaded).toBe(false);
    expect(reason()).toBeDefined();
    expect(result.current.can(Permission.SQL_QUERY)).toBe(false);

    expect(queryClient.getQueryState(prefetch("before"))).toBeUndefined();

    config.resolve({ effectivePermissions });

    await waitFor(() => {
      expect(result.current.can(Permission.SQL_QUERY)).toBe(true);
    });

    expect(result.current.isLoaded).toBe(true);
    expect(result.current.can(Permission.INSTANCES_UPDATE)).toBe(false);
    expect(reason()).toBeUndefined();

    const allowed = prefetch("warehouse");

    await waitFor(() => {
      expect(queryClient.getQueryData(allowed)).toMatchObject({
        database: { name: "instances/production/databases/warehouse" },
      });
    });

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
    expect(reason()).toBeDefined();

    expect(queryClient.getQueryData(queryKey)).toMatchObject({
      effectivePermissions,
    });

    expect(queryClient.getQueryState(prefetch("after"))).toBeUndefined();

    expect(
      consumeObservedConsoleError(
        (observedError) =>
          observedError instanceof UnexpectedResponseError &&
          observedError.info.status === unavailableStatus &&
          observedError.info.bodySnippet === unavailablePage
      )
    ).toBe(true);
  } finally {
    config.resolve({});

    unmount();

    await queryClient.cancelQueries();

    queryClient.clear();
  }
});
