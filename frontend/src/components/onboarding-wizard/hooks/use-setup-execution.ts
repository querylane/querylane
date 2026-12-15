import { Code } from "@connectrpc/connect";
import { useEffect, useEffectEvent, useRef } from "react";
import { SETUP_FAILURE_FALLBACK_MESSAGE } from "@/components/onboarding-wizard/constants";
import { shouldAutoRunSetup } from "@/components/onboarding-wizard/mappers";
import type {
  ConfigMethod,
  WizardPhase,
} from "@/components/onboarding-wizard/types";
import type { SetupAppDatabaseMutationVariables } from "@/hooks/api/onboarding";
import { observeTask } from "@/lib/background-task";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import type { AppUiError } from "@/lib/errors/types";
import { isAlreadyConfigured, toConnectError } from "@/lib/rpc/connect-errors";
import {
  buildEmbeddedSetupRequest,
  buildSetupAppDatabaseRequest,
} from "@/lib/setup/requests";
import { isNonEmptyString } from "@/lib/value-guards";
import type { PostgresConfig } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import type {
  EmbeddedSetupConfig,
  SetupProgressEvent,
} from "@/protogen/querylane/console/v1alpha1/onboarding_pb";
import { SetupStep } from "@/protogen/querylane/console/v1alpha1/onboarding_pb";

interface SetupExecutionOptions {
  getFailedEvent: () => SetupProgressEvent | null;
  onSuccess: () => void;
  phase: WizardPhase;
  runSetupMutation: (
    variables: SetupAppDatabaseMutationVariables
  ) => Promise<void>;
  selectedMethod: ConfigMethod | null;
  setConfigureValidationError: (error: AppUiError) => void;
  setStreamFailure: (error: AppUiError) => void;
  setupRunToken: number;
  submittedEmbeddedConfig: EmbeddedSetupConfig | null;
  submittedPostgresConfig: PostgresConfig | null;
}

type SetupFailureResolution =
  | {
      action: "configure";
      configureError: AppUiError;
    }
  | {
      action: "error_summary";
      streamError: AppUiError;
    }
  | {
      action: "success";
    };

interface ResolveSetupFailureOptions {
  error: unknown;
  failedEvent: SetupProgressEvent | null;
}

const resolveSetupFailureAction = ({
  error,
  failedEvent,
}: ResolveSetupFailureOptions) => {
  const connectError = toConnectError(error);

  const failureContext = {
    area: "onboarding-setup",
    stepDisplayName: (failedEvent?.displayName ?? "") || undefined,
    stepId:
      failedEvent?.stepId === SetupStep.UNSPECIFIED
        ? undefined
        : failedEvent?.stepId,
  } as const;

  const fallbackError =
    error instanceof Error ? error : new Error(SETUP_FAILURE_FALLBACK_MESSAGE);

  if (isAlreadyConfigured(connectError)) {
    return { action: "success" } satisfies SetupFailureResolution;
  }

  if (connectError.code === Code.InvalidArgument) {
    return {
      action: "configure",
      configureError: normalizeAppUiError(connectError, {
        ...failureContext,
        source: "setup",
      }),
    } satisfies SetupFailureResolution;
  }

  return {
    action: "error_summary",
    streamError: normalizeAppUiError(
      isNonEmptyString(failedEvent?.error)
        ? new Error(failedEvent.error)
        : fallbackError,
      {
        ...failureContext,
        source: failedEvent ? "setup_stream" : "setup",
      }
    ),
  } satisfies SetupFailureResolution;
};

const executeSetupRequest = async ({
  controller,
  runSetupMutation,
  selectedMethod,
  submittedEmbeddedConfig,
  submittedPostgresConfig,
}: {
  controller: AbortController;
  runSetupMutation: (
    variables: SetupAppDatabaseMutationVariables
  ) => Promise<void>;
  selectedMethod: "embedded" | "ui_configured";
  submittedEmbeddedConfig: EmbeddedSetupConfig | null;
  submittedPostgresConfig: PostgresConfig | null;
}) => {
  const request =
    selectedMethod === "ui_configured" && submittedPostgresConfig
      ? buildSetupAppDatabaseRequest(submittedPostgresConfig)
      : buildEmbeddedSetupRequest(
          submittedEmbeddedConfig
            ? {
                mode:
                  submittedEmbeddedConfig.mode === "ephemeral"
                    ? "ephemeral"
                    : "persistent",
              }
            : undefined
        );

  await runSetupMutation({
    request,
    signal: controller.signal,
  });
};

const useSetupExecution = ({
  getFailedEvent,
  onSuccess,
  phase,
  runSetupMutation,
  selectedMethod,
  setupRunToken,
  setConfigureValidationError,
  setStreamFailure,
  submittedEmbeddedConfig,
  submittedPostgresConfig,
}: SetupExecutionOptions) => {
  const setupAbortRef = useRef<AbortController | null>(null);

  const setupRequestOptionsRef = useRef({
    phase,
    runSetupMutation,
    selectedMethod,
    submittedEmbeddedConfig,
    submittedPostgresConfig,
  });

  const setupRunning = shouldAutoRunSetup(phase, selectedMethod);

  const abortSetup = () => {
    setupAbortRef.current?.abort();
  };

  const handleSetupSuccess = useEffectEvent(() => {
    onSuccess();
  });

  const handleSetupFailure = useEffectEvent((requestError: unknown) => {
    const resolution = resolveSetupFailureAction({
      error: requestError,
      failedEvent: getFailedEvent(),
    });

    if (resolution.action === "success") {
      onSuccess();

      return;
    }

    if (resolution.action === "configure") {
      setConfigureValidationError(resolution.configureError);

      return;
    }

    setStreamFailure(resolution.streamError);
  });

  const syncSetupExecutionOptions = function syncSetupExecutionOptions() {
    setupRequestOptionsRef.current = {
      phase,
      runSetupMutation,
      selectedMethod,
      submittedEmbeddedConfig,
      submittedPostgresConfig,
    };
  };

  useEffect(syncSetupExecutionOptions);

  useEffect(() => {
    const currentOptions = setupRequestOptionsRef.current;
    const { selectedMethod: method } = currentOptions;
    const controller = new AbortController();

    if (
      setupRunToken !== 0 &&
      shouldAutoRunSetup(currentOptions.phase, method)
    ) {
      setupAbortRef.current = controller;

      const submit = async () => {
        await executeSetupRequest({
          controller,
          runSetupMutation: currentOptions.runSetupMutation,
          selectedMethod: method,
          submittedEmbeddedConfig: currentOptions.submittedEmbeddedConfig,
          submittedPostgresConfig: currentOptions.submittedPostgresConfig,
        });

        if (!controller.signal.aborted) {
          handleSetupSuccess();
        }
      };

      observeTask(submit(), (setupError: unknown) => {
        if (!controller.signal.aborted) {
          handleSetupFailure(setupError);
        }
      });
    }

    return () => {
      controller.abort();
    };
  }, [setupRunToken]);

  return { abortSetup, setupRunning };
};

export { resolveSetupFailureAction, useSetupExecution };
