import { expect, test } from "@rstest/core";
import { act, renderHook } from "@testing-library/react";
import { SQLService } from "@/protogen/querylane/console/v1alpha1/sql_pb";
import {
  registerRpcHandlers,
  unaryRpc,
} from "../../../../quality/testing/connect.test-utils";
import { useSqlExecution } from "./use-execution";

test.each([
  { action: "cancelExplain", expected: "cancelled" },
  { action: "clear", expected: undefined },
] as const)(
  "$action aborts EXPLAIN and keeps plan state only for open tabs",
  async ({ action, expected }) => {
    const started = Promise.withResolvers<string>();
    const aborted: PromiseWithResolvers<void> = Promise.withResolvers();

    registerRpcHandlers(
      unaryRpc(SQLService.method.explainQuery, async (input, request) => {
        request.signal.addEventListener(
          "abort",
          () => {
            aborted.resolve();
          },
          {
            once: true,
          }
        );

        started.resolve(input.statement);

        await aborted.promise;

        return { plan: "[]" };
      })
    );

    const { result } = renderHook(() =>
      useSqlExecution({ databaseId: "sales", instanceId: "production" })
    );

    await act(async () => {
      const plan = result.current.explain("tab", "SELECT 1", {
        analyze: false,
      });

      await expect(started.promise).resolves.toBe("SELECT 1");

      result.current[action]("tab");

      await plan;

      await aborted.promise;
    });

    const { tab } = result.current.explains;

    expect(tab?.status).toBe(expected);
  }
);
