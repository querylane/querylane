import { createClient } from "@connectrpc/connect";
import type { StateCreator } from "zustand";
import { create } from "zustand";

import { captureException, logger } from "@/lib/diagnostics";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { reportAppUiError } from "@/lib/errors/reporting";
import type { AppUiError } from "@/lib/errors/types";
import { transport } from "@/lib/rpc/transport";
import { AppDatabaseStatus_State } from "@/protogen/querylane/console/v1alpha1/console_pb";
import type { GetOnboardingStateResponse } from "@/protogen/querylane/console/v1alpha1/onboarding_pb";
import { OnboardingService } from "@/protogen/querylane/console/v1alpha1/onboarding_pb";
import { registerSetupRequiredHandler } from "@/stores/setup/required-signal";
import type { RoutingWarningCode } from "@/stores/setup/routing";
import { resolveRoutingDecision } from "@/stores/setup/routing";

type SetupStatus =
  | "booting"
  | "boot_error"
  | "onboarding"
  | "verifying"
  | "ready";

interface SetupState {
  bootError: AppUiError | null;
  bootstrap: () => Promise<void>;
  onboardingState: GetOnboardingStateResponse | null;
  refreshOnboardingState: () => Promise<void>;
  setSetupRequired: () => void;
  showDegradedBanner: boolean;
  showWizardErrorBanner: boolean;
  status: SetupStatus;
  verifyAfterSetup: () => Promise<void>;
  warningCode: RoutingWarningCode | null;
}

const onboardingClient = createClient(OnboardingService, transport);

type SetupStoreCreator = StateCreator<SetupState>;

type SetupStoreSet = Parameters<SetupStoreCreator>[0];

type SetupStoreGet = Parameters<SetupStoreCreator>[1];

const warnIfNeeded = (warningCode: RoutingWarningCode | null) => {
  if (!warningCode) {
    return;
  }

  logger.warn("Inconsistent onboarding routing state", {
    area: "setup-store",
    warningCode,
  });
};

const createBootError = (
  error: unknown,
  context: {
    action: string;
    source: "boot" | "setup";
  }
) => {
  const uiError = normalizeAppUiError(error, {
    action: context.action,
    area: "setup-store",
    source: context.source,
  });

  reportAppUiError(uiError);

  return uiError;
};

const setBootError = (
  set: SetupStoreSet,
  error: unknown,
  context: {
    action: string;
    source: "boot" | "setup";
  }
) => {
  set({
    bootError: createBootError(error, context),
    status: "boot_error",
  });
};

const applyOnboardingState = (
  set: SetupStoreSet,
  response: GetOnboardingStateResponse
) => {
  const dbState =
    response.appDatabaseStatus?.state ?? AppDatabaseStatus_State.UNSPECIFIED;

  const decision = resolveRoutingDecision(response.isConfigured, dbState);

  warnIfNeeded(decision.warningCode);

  set({
    bootError: null,
    onboardingState: response,
    showDegradedBanner: decision.showDegradedBanner,
    showWizardErrorBanner: decision.showWizardErrorBanner,
    status: decision.routeTarget === "ready" ? "ready" : "onboarding",
    warningCode: decision.warningCode,
  });
};

const createRefreshOnboardingStateAction = (
  set: SetupStoreSet,
  requestSequence: { current: number }
) =>
  (async () => {
    requestSequence.current += 1;

    const requestId = requestSequence.current;

    try {
      const response = await onboardingClient.getOnboardingState({});

      if (requestId !== requestSequence.current) {
        return;
      }

      applyOnboardingState(set, response);
    } catch (error) {
      if (requestId !== requestSequence.current) {
        return;
      }

      setBootError(set, error, {
        action: "refreshOnboardingState",
        source: "boot",
      });
    }
  }) satisfies SetupState["refreshOnboardingState"];

const createBootstrapAction = (set: SetupStoreSet, get: SetupStoreGet) =>
  (async () => {
    set({
      bootError: null,
      status: "booting",
    });

    await get().refreshOnboardingState();
  }) satisfies SetupState["bootstrap"];

const createVerifyAfterSetupAction = (
  set: SetupStoreSet,
  requestSequence: { current: number }
) =>
  (async () => {
    set({
      bootError: null,
      status: "verifying",
    });

    requestSequence.current += 1;

    const requestId = requestSequence.current;

    try {
      const response = await onboardingClient.getOnboardingState({});

      if (requestId !== requestSequence.current) {
        return;
      }

      applyOnboardingState(set, response);
    } catch (error) {
      if (requestId !== requestSequence.current) {
        return;
      }

      setBootError(set, error, {
        action: "verifyAfterSetup",
        source: "setup",
      });
    }
  }) satisfies SetupState["verifyAfterSetup"];

const createSetSetupRequiredAction = (set: SetupStoreSet, get: SetupStoreGet) =>
  (() => {
    set({
      bootError: null,
      onboardingState: null,
      showWizardErrorBanner: false,
      status: "onboarding",
      warningCode: null,
    });

    get()
      .refreshOnboardingState()
      .catch((refreshError: unknown) => {
        captureException(refreshError);
      });
  }) satisfies SetupState["setSetupRequired"];

const createSetupStore = () => {
  const requestSequence = { current: 0 };

  return create<SetupState>()((set, get) => ({
    bootError: null,
    bootstrap: createBootstrapAction(set, get),
    onboardingState: null,
    refreshOnboardingState: createRefreshOnboardingStateAction(
      set,
      requestSequence
    ),
    setSetupRequired: createSetSetupRequiredAction(set, get),
    showDegradedBanner: false,
    showWizardErrorBanner: false,
    status: "booting",
    verifyAfterSetup: createVerifyAfterSetupAction(set, requestSequence),
    warningCode: null,
  }));
};

const setupStore = createSetupStore();

registerSetupRequiredHandler(() => {
  setupStore.getState().setSetupRequired();
});

export { setupStore as useSetupStore };
