import { expect, test } from "@rstest/core";
import { act, renderHook } from "@testing-library/react";
import { OnboardingService } from "@/protogen/querylane/console/v1alpha1/onboarding_pb";
import { createQueryWrapper } from "@/test/query-providers.test-utils";
import {
  registerRpcHandlers,
  respondToRpc,
} from "../../../quality/testing/connect.test-utils";
import { useWatchConfigChanges } from "./onboarding";

test("retry starts one new setup watch and releases its callers when the wizard closes", async () => {
  const first: PromiseWithResolvers<void> = Promise.withResolvers();
  const retried: PromiseWithResolvers<void> = Promise.withResolvers();
  const stops: Promise<void>[] = [];

  registerRpcHandlers(
    respondToRpc(
      OnboardingService.method.watchConfigChanges,
      async ({ signal }) => {
        const aborted: PromiseWithResolvers<void> = Promise.withResolvers();

        signal.addEventListener(
          "abort",
          () => {
            aborted.resolve();
          },
          { once: true }
        );

        stops.push(aborted.promise);

        (stops.length === 1 ? first : retried).resolve();

        await aborted.promise;

        return new Response(null);
      }
    )
  );

  const { wrapper } = createQueryWrapper();

  const { result, unmount } = renderHook(
    () => useWatchConfigChanges({ enabled: true }),
    { wrapper }
  );

  const attempts: Promise<void>[] = [];

  await first.promise;

  act(() => {
    attempts.push(result.current.retry(), result.current.retry());
  });

  await retried.promise;

  expect(result.current.retryPending).toBe(true);

  unmount();

  await Promise.all([...attempts, ...stops]);

  expect(stops).toHaveLength(2);
});
