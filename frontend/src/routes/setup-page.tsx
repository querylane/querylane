import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import { AccessDenied } from "@/components/access/permission-gate";
import { OnboardingWizard } from "@/components/onboarding-wizard/wizard";
import { BrandedLoadingState } from "@/components/section-feedback/branded-loading-state";
import { AppInlineError } from "@/components/shell/errors/error-view";
import { useConsoleConfigStatus, usePermissions } from "@/hooks/api/console";
import { observeTask } from "@/lib/background-task";
import { useDb } from "@/lib/database/context-state";
import { logger } from "@/lib/diagnostics";
import { errorMessageOf } from "@/lib/errors/message";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import { useBlockingErrorStore } from "@/stores/blocking-error-store";
import { useOnboardingWizardStore } from "@/stores/onboarding-wizard-store";
import { useSetupStore } from "@/stores/setup/store";

export const SetupRoutePage = () => {
  const navigate = useNavigate({ from: "/setup" });
  const search = useSearch({ from: "/setup" });
  const wizardPhase = useOnboardingWizardStore((state) => state.phase);

  const wizardMethod = useOnboardingWizardStore(
    (state) => state.selectedMethod
  );

  const syncWizardMethodToUrl = function syncWizardMethodToUrl() {
    const urlMethod =
      wizardPhase === "method_selection"
        ? undefined
        : (wizardMethod ?? undefined);

    if (wizardMethod === null || search.method === urlMethod) {
      return;
    }

    handleNavigationResult(
      navigate({
        replace: true,
        search: (previous) => ({ ...previous, method: urlMethod }),
      }),
      { area: "setup.method-sync" }
    );
  };

  useEffect(syncWizardMethodToUrl, [
    navigate,
    search.method,
    wizardMethod,
    wizardPhase,
  ]);

  const blockingError = useBlockingErrorStore((state) => state.blockingError);

  const clearBlockingError = useBlockingErrorStore(
    (state) => state.clearBlockingError
  );

  const setupDisabled = useSetupStore(
    (state) =>
      state.status === "onboarding" &&
      state.onboardingState?.availableMethods.length === 0
  );

  const status = useSetupStore((state) => state.status);
  const verifyAfterSetup = useSetupStore((state) => state.verifyAfterSetup);
  const { instances, queryStates } = useDb();
  const instancesState = queryStates.instances;
  const hasInstanceError = Boolean(instancesState.error);
  const canCreate = usePermissions().can(Permission.INSTANCES_CREATE);
  const { isConfigManaged, isLoaded: isModeLoaded } = useConsoleConfigStatus();

  const handleSetupNavigation = function handleSetupNavigation() {
    if (
      status !== "ready" ||
      !(instancesState.hasResolved || hasInstanceError) ||
      !isModeLoaded
    ) {
      return;
    }

    clearBlockingError();

    if (
      instancesState.status === "success" &&
      instances.length === 0 &&
      !isConfigManaged &&
      canCreate
    ) {
      handleNavigationResult(navigate({ replace: true, to: "/new-instance" }), {
        area: "setup.new-instance",
      });

      return;
    }

    handleNavigationResult(
      navigate({ href: search.returnTo ?? "/", replace: true }),
      { area: "setup.return" }
    );
  };

  useEffect(handleSetupNavigation, [
    clearBlockingError,
    instances.length,
    hasInstanceError,
    instancesState.hasResolved,
    instancesState.status,
    canCreate,
    isConfigManaged,
    isModeLoaded,
    navigate,
    search.returnTo,
    status,
  ]);

  if (status === "ready" && !instancesState.hasResolved && !hasInstanceError) {
    return (
      <BrandedLoadingState
        description="Looking up available instances."
        title="Loading Querylane"
        variant="fullscreen"
      />
    );
  }

  if (setupDisabled) {
    return (
      <AccessDenied
        feature="Setting up Querylane"
        permission={Permission.SETUP_MANAGE}
      />
    );
  }

  const finishSetup = () => {
    observeTask(verifyAfterSetup(), (verificationError: unknown) => {
      logger.warn("Setup verification failed", {
        area: "setup.verify-after-finish",
        errorMessage: errorMessageOf(verificationError),
      });
    });
  };

  return (
    <main className="min-h-dvh bg-background">
      <div className="flex w-full flex-col">
        {blockingError && blockingError.blockingReason !== "setup_required" ? (
          <AppInlineError error={blockingError} />
        ) : null}
        <OnboardingWizard
          initialMethod={search.method}
          onFinish={finishSetup}
          open={true}
        />
      </div>
    </main>
  );
};
