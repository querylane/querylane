import { afterEach, expect, test } from "@rstest/core";
import { AppDatabaseStatus_State } from "@/protogen/querylane/console/v1alpha1/console_pb";
import { OnboardingService } from "@/protogen/querylane/console/v1alpha1/onboarding_pb";
import {
  registerRpcHandlers,
  respondToRpc,
  rpcJson,
  unaryRpc,
} from "../../../quality/testing/connect.test-utils";
import { useSetupStore } from "./store";

afterEach(() => {
  useSetupStore.setState(useSetupStore.getInitialState(), true);
});

test.each([
  { fails: false, outcome: "success" },
  { fails: true, outcome: "failure" },
])(
  "an older onboarding $outcome cannot undo a verified setup",
  async ({ fails }) => {
    const started: PromiseWithResolvers<void> = Promise.withResolvers();
    const releaseStale: PromiseWithResolvers<void> = Promise.withResolvers();
    const method = OnboardingService.method.getOnboardingState;

    registerRpcHandlers(
      respondToRpc(method, async () => {
        started.resolve();

        await releaseStale.promise;

        return fails
          ? rpcJson({ code: "unavailable", message: "Stale check failed" }, 503)
          : rpcJson({
              appDatabaseStatus: { state: "STATE_NOT_CONFIGURED" },
              isConfigured: false,
            });
      })
    );

    const stale = useSetupStore.getState().refreshOnboardingState();

    try {
      await started.promise;

      registerRpcHandlers(
        unaryRpc(method, () => ({
          appDatabaseStatus: { state: AppDatabaseStatus_State.READY },
          isConfigured: true,
        }))
      );

      await useSetupStore.getState().verifyAfterSetup();

      expect(useSetupStore.getState().status).toBe("ready");
    } finally {
      releaseStale.resolve();

      await stale;
    }

    expect(useSetupStore.getState()).toMatchObject({
      bootError: null,
      onboardingState: { isConfigured: true },
      status: "ready",
    });
  }
);
