import { cn } from "cn";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { EmbeddedPhase } from "@/components/onboarding-wizard/phases/embedded-phase";
import { ErrorSummaryPhase } from "@/components/onboarding-wizard/phases/error-summary-phase";
import { ManualYamlPhase } from "@/components/onboarding-wizard/phases/manual-yaml-phase";
import { MethodSelectionPhase } from "@/components/onboarding-wizard/phases/method-selection-phase";
import { ProgressPhase } from "@/components/onboarding-wizard/phases/progress-phase";
import { UiConfiguredPhase } from "@/components/onboarding-wizard/phases/ui-configured-phase";
import {
  ConfigRail,
  ProgressRail,
  SelectionRail,
} from "@/components/onboarding-wizard/rail";
import { WizardPage } from "@/components/onboarding-wizard/shared/wizard-page";
import type {
  ConfigMethod,
  WizardPhase,
} from "@/components/onboarding-wizard/types";
import { Logo } from "@/components/shell/brand-logo";
import { AppInlineError } from "@/components/shell/errors/error-view";
import { Spinner } from "@/components/ui/feedback/spinner";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Card, CardContent } from "@/components/ui/querylane/content/card/card";
import { captureException } from "@/lib/diagnostics";
import type { AppUiError } from "@/lib/errors/types";
import { useOnboardingWizardStore } from "@/stores/onboarding-wizard-store";
import { useSetupStore } from "@/stores/setup/store";
import styles from "./wizard-content.module.css";

const {
  backdrop: backdropClass,
  dotPattern: dotPatternClass,
  linePattern: linePatternClass,
} = styles;

const getStepCounter = (phase: WizardPhase) => {
  if (phase === "method_selection") {
    return "1 / 3";
  }

  if (
    phase === "configure_ui" ||
    phase === "configure_yaml" ||
    phase === "configure_embedded"
  ) {
    return "2 / 3";
  }

  return "3 / 3";
};

interface RailModel {
  caption: string;
  visual: ReactNode;
}

const getRailModel = (
  phase: WizardPhase,
  selectedMethod: ConfigMethod | null
) => {
  if (phase === "method_selection") {
    return {
      caption: "Your configuration hub for connections, queries, and history.",
      visual: <SelectionRail />,
    } satisfies RailModel;
  }

  if (phase === "configure_ui") {
    return {
      caption: "We’ll handle the configuration for you.",
      visual: <ConfigRail />,
    } satisfies RailModel;
  }

  if (phase === "configure_yaml") {
    return {
      caption: "Keep your configuration in versioned files and watched paths.",
      visual: <ConfigRail compact={true} />,
    } satisfies RailModel;
  }

  if (phase === "configure_embedded") {
    return {
      caption: "Embedded PostgreSQL, managed by Querylane on this machine.",
      visual: <ConfigRail compact={true} />,
    } satisfies RailModel;
  }

  if (phase === "progress_success") {
    return {
      caption: "Your Querylane instance is ready to explore.",
      visual: <ProgressRail success={true} />,
    } satisfies RailModel;
  }

  if (phase === "progress_waiting_for_config") {
    return {
      caption: "Save your config file to continue setup.",
      visual: <ProgressRail />,
    } satisfies RailModel;
  }

  return {
    caption:
      selectedMethod === "embedded"
        ? "Setting up embedded PostgreSQL and the Querylane metadata schema."
        : "Applying your database setup and finalizing configuration.",
    visual: <ProgressRail />,
  } satisfies RailModel;
};

const LoadingContent = ({ onRefresh }: { onRefresh: () => Promise<void> }) => {
  const refresh = async () => {
    try {
      await onRefresh();
    } catch (error) {
      captureException(error);
    }
  };

  return (
    <WizardPage
      description="Fetching setup options from the server and checking which onboarding methods are available in this environment."
      footer={
        <div className="flex justify-end">
          <Button
            className="h-9"
            onClick={refresh}
            presentation="onboarding-primary"
          >
            Refresh
            <ChevronRight className="size-4" />
          </Button>
        </div>
      }
      title="Loading onboarding state"
    >
      <div className="flex h-full items-center justify-center">
        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/3 px-4 py-3 text-sm text-white/68">
          <Spinner className="size-4" />
          Checking Querylane setup prerequisites…
        </div>
      </div>
    </WizardPage>
  );
};

const renderWizardPhase = (phase: WizardPhase) => {
  switch (phase) {
    case "method_selection": {
      return <MethodSelectionPhase />;
    }
    case "configure_ui": {
      return <UiConfiguredPhase />;
    }
    case "configure_yaml": {
      return <ManualYamlPhase />;
    }
    case "configure_embedded": {
      return <EmbeddedPhase />;
    }
    case "progress_running":
    case "progress_waiting_for_config":
    case "progress_success": {
      return <ProgressPhase />;
    }
    case "error_summary": {
      return <ErrorSummaryPhase />;
    }
    default: {
      return phase satisfies never;
    }
  }
};

const CONFIGURE_PHASES = new Set<WizardPhase>([
  "configure_ui",
  "configure_yaml",
  "configure_embedded",
]);

const isConfigurePhase = (phase: WizardPhase) => CONFIGURE_PHASES.has(phase);

const OnboardingStageContent = ({
  configureError,
  phase,
  showWizardErrorBanner,
  wizardStateError,
}: {
  configureError: AppUiError | null;
  phase: WizardPhase;
  showWizardErrorBanner: boolean;
  wizardStateError: string | undefined;
}) => {
  const showPreviousErrorBanner =
    showWizardErrorBanner &&
    Boolean(wizardStateError) &&
    phase === "method_selection";

  const showConfigureError = Boolean(configureError) && isConfigurePhase(phase);

  return (
    <>
      {showPreviousErrorBanner ? (
        <div className="rounded-2xl border border-warning-400/18 bg-warning-500/8 px-4 py-3">
          <div className="text-base font-medium text-warning-50">
            Previous setup attempt failed
          </div>
          <p className="mt-1.5 text-sm leading-6 text-warning-50/78">
            {wizardStateError}
          </p>
        </div>
      ) : null}

      {showConfigureError && configureError ? (
        <AppInlineError error={configureError} />
      ) : null}

      {renderWizardPhase(phase)}
    </>
  );
};

export const OnboardingWizardContent = () => {
  const onboardingState = useSetupStore((state) => state.onboardingState);

  const refreshOnboardingState = useSetupStore(
    (state) => state.refreshOnboardingState
  );

  const showWizardErrorBanner = useSetupStore(
    (state) => state.showWizardErrorBanner
  );

  const configureError = useOnboardingWizardStore(
    (state) => state.configureError
  );

  const phase = useOnboardingWizardStore((state) => state.phase);

  const selectedMethod = useOnboardingWizardStore(
    (state) => state.selectedMethod
  );

  const wizardStateError = onboardingState?.appDatabaseStatus?.error;
  const railModel = getRailModel(phase, selectedMethod);

  const mainContent = onboardingState ? (
    <OnboardingStageContent
      configureError={configureError}
      phase={phase}
      showWizardErrorBanner={showWizardErrorBanner}
      wizardStateError={wizardStateError}
    />
  ) : (
    <LoadingContent onRefresh={refreshOnboardingState} />
  );

  return (
    <div className="dark w-full">
      <div
        className="relative min-h-dvh overflow-hidden bg-onboarding-backdrop px-4 py-6 sm:px-6 sm:py-8"
        data-onboarding-shell=""
      >
        <div
          className={cn("pointer-events-none absolute inset-0", backdropClass)}
        />
        <div
          className={cn(
            "pointer-events-none absolute inset-0 [background-size:40px_40px] opacity-20",
            dotPatternClass
          )}
        />
        <div className="relative mx-auto flex min-h-[calc(100dvh-3rem)] w-full max-w-4xl items-center justify-center xl:max-w-5xl">
          <Card
            className="relative w-full overflow-hidden"
            data-onboarding-panel=""
            data-testid="onboarding-panel"
            presentation="onboarding"
          >
            <CardContent presentation="flush">
              <div className="grid grid-cols-1 lg:min-h-[460px] lg:grid-cols-[minmax(0,1.2fr)_minmax(250px,0.8fr)]">
                <section className="flex flex-col bg-onboarding-card p-5 sm:p-6 lg:p-7">
                  <div className="mx-auto flex size-full max-w-4xl flex-1 flex-col">
                    <div className="mb-5 flex items-center justify-between gap-4 text-white/62">
                      <Logo className="text-white" size={22} />
                      <div className="rounded-full border border-white/10 bg-white/3 px-3 py-1 text-xs font-medium tracking-display text-white/62">
                        {getStepCounter(phase)}
                      </div>
                    </div>
                    <div className="flex flex-1 flex-col gap-4">
                      {mainContent}
                    </div>
                  </div>
                </section>
                <aside
                  className="relative hidden border-white/10 bg-onboarding-grid lg:block lg:border-l"
                  data-onboarding-rail=""
                >
                  <div
                    className={cn(
                      "pointer-events-none absolute inset-0 [background-size:64px_64px] opacity-35",
                      linePatternClass
                    )}
                  />
                  <div className="relative flex h-full flex-col items-center justify-center gap-5 px-5 py-6">
                    {railModel.visual}
                    <p className="max-w-[300px] text-center text-xs leading-5 text-white/58 xl:text-sm xl:leading-6">
                      {railModel.caption}
                    </p>
                  </div>
                </aside>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
