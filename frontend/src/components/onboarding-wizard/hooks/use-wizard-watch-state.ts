import { WATCH_NOTICE_MESSAGE } from "@/components/onboarding-wizard/constants";
import type { WatchErrorReason } from "@/hooks/api/onboarding";
import { useWatchConfigChanges } from "@/hooks/api/onboarding";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import type { AppUiError } from "@/lib/errors/types";
import type { StepProgressCallback } from "@/lib/setup/requests";

interface UseWizardWatchStateOptions {
  enabled: boolean;
  handleProgressEvent: StepProgressCallback;
  onSuccess: () => void;
  setStreamFailure: (error: AppUiError) => void;
  setWatchNotice: (notice: string | null) => void;
}

export const useWizardWatchState = ({
  enabled,
  handleProgressEvent,
  onSuccess,
  setStreamFailure,
  setWatchNotice,
}: UseWizardWatchStateOptions) =>
  useWatchConfigChanges({
    enabled,
    onComplete: () => {
      onSuccess();
    },
    onError: (error: Error, reason: WatchErrorReason) => {
      if (reason === "failed_step") {
        setStreamFailure(
          normalizeAppUiError(error, {
            area: "onboarding-watch",
            source: "setup_stream",
          })
        );

        return;
      }

      setWatchNotice(WATCH_NOTICE_MESSAGE);
    },
    onProgress: handleProgressEvent,
  });
