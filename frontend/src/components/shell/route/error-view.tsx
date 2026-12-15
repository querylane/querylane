"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { useRouter } from "@tanstack/react-router";
import { DEFAULT_CONFIG_FILE_PATH } from "@/components/instance-connection/config-managed/guidance";
import { ChunkLoadRecoveryPage } from "@/components/shell/errors/chunk-load-recovery-page";
import { AppErrorView } from "@/components/shell/errors/error-view";
import { InternalStorageRecoveryDialog } from "@/components/shell/errors/internal-storage-recovery";
import { isChunkLoadError } from "@/lib/chunk-load-recovery";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { waitForNextFrame } from "@/lib/wait-for-next-frame";
import { useSetupStore } from "@/stores/setup/store";

interface RouteErrorViewProps
  extends Pick<ErrorComponentProps, "error" | "reset"> {
  fillViewport?: boolean;
}

export const RouteErrorView = ({
  fillViewport = false,
  error,
  reset,
}: RouteErrorViewProps) => {
  const router = useRouter();
  const queryClient = useQueryClient();

  const showDegradedRecovery = useSetupStore(
    (state) => state.showDegradedBanner
  );

  const configFilePath = useSetupStore(
    (state) =>
      (state.onboardingState?.configFilePath ?? "") || DEFAULT_CONFIG_FILE_PATH
  );

  const retry = async () => {
    await waitForNextFrame();

    await queryClient.refetchQueries({
      predicate: (query) => query.state.status === "error",
    });

    reset();

    await router.invalidate();
  };

  if (isChunkLoadError(error)) {
    return (
      <ChunkLoadRecoveryPage
        containerClassName={fillViewport ? "min-h-[60vh]" : undefined}
        error={error}
      />
    );
  }

  const uiError = normalizeAppUiError(error, {
    area: "router",
    source: "router",
  });

  return (
    <AppErrorView
      actions={
        showDegradedRecovery ? (
          <InternalStorageRecoveryDialog configFilePath={configFilePath} />
        ) : undefined
      }
      containerClassName={fillViewport ? "min-h-[60vh]" : undefined}
      error={uiError}
      onRetry={retry}
      retryLabel="Try again"
      variant="page"
    />
  );
};
