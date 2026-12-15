import {
  ArrowLeft,
  RefreshCw,
  Settings2,
  TriangleExclamationPoint,
} from "lucide-react";
import { DEFAULT_CONFIG_FILE_PATH } from "@/components/instance-connection/config-managed/guidance";
import { WizardPage } from "@/components/onboarding-wizard/shared/wizard-page";
import { RetryActionButton } from "@/components/section-feedback/retry-action-button";
import { AppInlineError } from "@/components/shell/errors/error-view";
import { Button } from "@/components/ui/querylane/buttons/button";
import type { AppUiError } from "@/lib/errors/types";
import { isNonEmptyString } from "@/lib/value-guards";
import { waitForNextFrame } from "@/lib/wait-for-next-frame";
import { useOnboardingWizardStore } from "@/stores/onboarding-wizard-store";
import { useSetupStore } from "@/stores/setup/store";

const CONFIG_ERROR_PATTERNS = [
  /password authentication/iu,
  /no pg_hba\.conf/iu,
  /could not connect/iu,
  /connection refused/iu,
  /host not found/iu,
  /name resolution/iu,
  /no such host/iu,
  /invalid argument/iu,
  /authentication failed/iu,
  /role .+ does not exist/iu,
  /database .+ does not exist/iu,
  /needs CREATE privileges/iu,
  /port \d+ is already in use/iu,
  /ssl.*required/iu,
  /certificate/iu,
  /timeout/iu,
];

const STORAGE_FULL_PATTERNS = [
  /no space left on device/iu,
  /\benospc\b/iu,
  /disk (?:is )?full/iu,
  /not enough (?:disk )?space/iu,
];

const isLikelyConfigurationError = (errorMessage: string) =>
  CONFIG_ERROR_PATTERNS.some((pattern) => pattern.test(errorMessage));

const isStorageFullError = (errorMessage: string) =>
  STORAGE_FULL_PATTERNS.some((pattern) => pattern.test(errorMessage));

type SetupErrorKind = "configuration" | "storage_full" | "transient";

const classifySetupError = (errorText: string) => {
  if (isStorageFullError(errorText)) {
    return "storage_full";
  }

  if (isLikelyConfigurationError(errorText)) {
    return "configuration";
  }

  return "transient";
};

const presentStreamError = (
  streamError: AppUiError | null,
  errorKind: SetupErrorKind
) => {
  if (!(streamError && errorKind === "storage_full")) {
    return streamError;
  }

  return {
    ...streamError,
    retryGuidance:
      "Free disk space where Querylane stores embedded PostgreSQL data, then retry.",
    summary: "Embedded PostgreSQL could not write its data.",
    title: "Storage full",
  } satisfies AppUiError | null;
};

const buildSetupFailureDescription = ({
  failedStepIndex,
  failedStepName,
  totalCount,
}: {
  failedStepIndex: number;
  failedStepName: string | undefined;
  totalCount: number;
}) => {
  if (!isNonEmptyString(failedStepName)) {
    return "Setup stopped before Querylane could finish configuring the metadata database. Review the error details below and retry when you're ready.";
  }

  const position =
    failedStepIndex >= 0
      ? ` (step ${failedStepIndex + 1} of ${totalCount})`
      : "";

  return `Setup failed during "${failedStepName}"${position}. Review the error details below.`;
};

const SetupErrorHint = ({ errorKind }: { errorKind: SetupErrorKind }) => {
  if (errorKind === "storage_full") {
    return null;
  }

  if (errorKind === "configuration") {
    return (
      <div className="flex items-start gap-4 rounded-xl border border-warning-400/20 bg-warning-500/6 px-4 py-3">
        <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-warning-400" />
        <div className="space-y-1">
          <div className="text-base font-medium text-warning-100">
            Likely a configuration issue
          </div>
          <p className="text-sm text-warning-100/70">
            This error usually means the connection details need adjusting.
            Click <strong>Reconfigure</strong> to update your settings.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-4 rounded-xl border border-info-400/20 bg-info-500/6 px-4 py-3">
      <RefreshCw className="mt-0.5 size-4 shrink-0 text-info-400" />
      <div className="space-y-1">
        <div className="text-base font-medium text-info-100">
          May be a transient issue
        </div>
        <p className="text-sm text-info-100/70">
          This could be a temporary problem. Try clicking <strong>Retry</strong>{" "}
          first. If it persists, reconfigure your connection.
        </p>
      </div>
    </div>
  );
};

const ErrorSummaryFooter = ({
  clearStreamFailure,
  errorKind,
  goBackToMethodSelection,
  goToConfigure,
  retry,
}: {
  clearStreamFailure: () => void;
  errorKind: SetupErrorKind;
  goBackToMethodSelection: () => void;
  goToConfigure: () => void;
  retry: () => void;
}) => {
  const retryAfterPaint = async () => {
    await waitForNextFrame();

    retry();
  };

  const startOver = () => {
    clearStreamFailure();

    goBackToMethodSelection();
  };

  const reconfigure = () => {
    clearStreamFailure();

    goToConfigure();
  };

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-2">
        <Button
          className="h-9"
          onClick={startOver}
          presentation="onboarding-secondary"
          variant="ghost"
        >
          <ArrowLeft className="size-4" />
          Start over
        </Button>
        {errorKind === "storage_full" ? null : (
          <Button
            className="h-9"
            onClick={reconfigure}
            presentation="onboarding-secondary"
            variant="ghost"
          >
            <Settings2 className="size-4" />
            Reconfigure
          </Button>
        )}
      </div>
      <RetryActionButton
        className="h-9"
        label="Retry"
        onRetry={retryAfterPaint}
        pendingLabel="Retrying…"
        presentation="onboarding-primary"
        variant="default"
      />
    </div>
  );
};

export const ErrorSummaryPhase = () => {
  const goToConfigure = useOnboardingWizardStore(
    (state) => state.goToConfigure
  );

  const goBackToMethodSelection = useOnboardingWizardStore(
    (state) => state.goBackToMethodSelection
  );

  const retry = useOnboardingWizardStore(
    (state) => state.retryFromErrorSummary
  );

  const clearStreamFailure = useOnboardingWizardStore(
    (state) => state.clearStreamFailure
  );

  const streamError = useOnboardingWizardStore((state) => state.streamError);
  const failedEvent = useOnboardingWizardStore((state) => state.failedEvent);

  const progressEvents = useOnboardingWizardStore(
    (state) => state.progressEvents
  );

  const configFilePath = useSetupStore(
    (state) =>
      (state.onboardingState?.configFilePath ?? "") || DEFAULT_CONFIG_FILE_PATH
  );

  const failedStepName = failedEvent?.displayName;
  const failedStepError = failedEvent?.error;

  const failedStepIndex = failedEvent
    ? progressEvents.findIndex((e) => e.stepId === failedEvent.stepId)
    : -1;

  const totalCount = progressEvents.length;

  const errorText =
    [failedStepError, streamError?.title].find((value) =>
      isNonEmptyString(value)
    ) ?? "An unknown error occurred";

  const errorKind = classifySetupError(errorText);
  const presentedStreamError = presentStreamError(streamError, errorKind);

  return (
    <WizardPage
      description={buildSetupFailureDescription({
        failedStepIndex,
        failedStepName,
        totalCount,
      })}
      footer={
        <ErrorSummaryFooter
          clearStreamFailure={clearStreamFailure}
          errorKind={errorKind}
          goBackToMethodSelection={goBackToMethodSelection}
          goToConfigure={goToConfigure}
          retry={retry}
        />
      }
      title="Setup failed"
    >
      <div className="space-y-5">
        <SetupErrorHint errorKind={errorKind} />

        {isNonEmptyString(failedStepName) ? (
          <div className="rounded-xl border border-negative-400/18 bg-negative-500/6 px-4 py-3">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-negative-500/18 px-3 py-1 text-sm font-medium text-negative-200">
                  Failed step
                </span>
                <span className="text-base font-medium text-white">
                  {failedStepName}
                </span>
              </div>
              {isNonEmptyString(failedStepError) &&
              errorKind !== "storage_full" ? (
                <p className="text-sm text-negative-200/80">
                  {failedStepError}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {presentedStreamError ? (
          <AppInlineError
            error={presentedStreamError}
            reportBug={errorKind !== "storage_full"}
          />
        ) : null}

        {errorKind === "storage_full" ? null : (
          <div className="space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3">
            <div className="text-sm font-medium text-foreground">
              Configuration file
            </div>
            <code className="block rounded-lg bg-muted px-3 py-2 text-xs break-all text-muted-foreground">
              {configFilePath}
            </code>
            <p className="text-sm leading-6 text-muted-foreground">
              Use <strong>Start over</strong> to choose another storage method
              or <strong>Reconfigure</strong> to update this connection.
            </p>
          </div>
        )}
      </div>
    </WizardPage>
  );
};
