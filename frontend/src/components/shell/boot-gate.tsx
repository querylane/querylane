"use client";

import { Code } from "@connectrpc/connect";
import { useLocation } from "@tanstack/react-router";
import type React from "react";
import { useEffect, useRef } from "react";
import { DEFAULT_CONFIG_FILE_PATH } from "@/components/instance-connection/config-managed/guidance";
import { BrandedLoadingState } from "@/components/section-feedback/branded-loading-state";
import { useRetainedRetryError } from "@/components/section-feedback/use-retained-retry-error";
import { AppErrorView } from "@/components/shell/errors/error-view";
import { InternalStorageRecoveryAction } from "@/components/shell/errors/internal-storage-recovery";
import { AppShellFrame } from "@/components/shell/frame";
import { observeTask } from "@/lib/background-task";
import { captureException } from "@/lib/diagnostics";
import {
  getBlockingRoutePath,
  isAppDatabaseUnavailableError,
  normalizeAppUiError,
} from "@/lib/errors/normalize";
import type { AppUiError } from "@/lib/errors/types";
import { isNonEmptyString } from "@/lib/value-guards";
import { useBlockingErrorStore } from "@/stores/blocking-error-store";
import { useSetupStore } from "@/stores/setup/store";

const GENERIC_ERROR_TITLES = new Set(["Unexpected error", "Request failed"]);

const presentBootError = (error: AppUiError) => {
  const isBootPathFailure =
    error.connectReason === null &&
    (error.code === Code.DeadlineExceeded ||
      error.code === Code.Unavailable ||
      GENERIC_ERROR_TITLES.has(error.title));

  if (!isBootPathFailure) {
    return error;
  }

  const summary =
    error.code === Code.DeadlineExceeded
      ? "Querylane did not respond before the request timed out."
      : "The interface loaded, but the Querylane server is not responding.";

  return {
    ...error,
    message: summary,
    retryGuidance:
      "Check that the Querylane server is running and that your network or proxy can reach it, then retry.",
    summary,
    title: "Cannot reach Querylane",
  } satisfies AppUiError;
};

const FullscreenMessage = ({
  action,
  description,
  title,
}: {
  action?: React.ReactNode | undefined;
  description?: string | undefined;
  title: string;
}) => (
  <div
    aria-live="polite"
    className="flex min-h-dvh items-center justify-center p-4"
  >
    <div className="max-w-md space-y-4 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {isNonEmptyString(description) ? (
        <p className="text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action}
    </div>
  </div>
);

const shouldRenderBlockingRoute = (
  hasBootError: boolean,
  blockingRoute: string | null,
  pathname: string
) => hasBootError && blockingRoute !== null && pathname === blockingRoute;

export const BootGate = ({ children }: { children: React.ReactElement }) => {
  const bootError = useSetupStore((state) => state.bootError);
  const bootstrap = useSetupStore((state) => state.bootstrap);

  const configFilePath = useSetupStore(
    (state) =>
      (state.onboardingState?.configFilePath ?? "") || DEFAULT_CONFIG_FILE_PATH
  );

  const status = useSetupStore((state) => state.status);
  const blockingError = useBlockingErrorStore((state) => state.blockingError);
  const bootstrappedRef = useRef<boolean>(false);

  const blockingRoute = getBlockingRoutePath(
    blockingError?.blockingReason ?? null
  );

  const pathname = useLocation({
    select: (location) => location.pathname,
  });

  const fallbackBootError = normalizeAppUiError(
    new Error("Cannot connect to server"),
    {
      area: "boot-gate",
      source: "boot",
    }
  );

  const activeBootError =
    status === "boot_error" ? (bootError ?? fallbackBootError) : null;

  const { displayedError, retry } = useRetainedRetryError({
    error: activeBootError,
    onRetry: bootstrap,
  });

  const bootstrapOnce = function bootstrapOnce() {
    if (bootstrappedRef.current) {
      return;
    }

    bootstrappedRef.current = true;

    observeTask(bootstrap(), captureException);
  };

  useEffect(bootstrapOnce, [bootstrap]);

  if (
    shouldRenderBlockingRoute(status === "boot_error", blockingRoute, pathname)
  ) {
    return children;
  }

  if (displayedError) {
    return (
      <AppShellFrame>
        <AppErrorView
          actions={
            <InternalStorageRecoveryAction
              configFilePath={configFilePath}
              show={isAppDatabaseUnavailableError(displayedError.originalError)}
            />
          }
          error={presentBootError(displayedError)}
          onRetry={retry}
          retryLabel="Retry"
          variant="page"
        />
      </AppShellFrame>
    );
  }

  if (status === "booting") {
    return (
      <BrandedLoadingState
        description="Connecting to Querylane"
        title="Loading Querylane"
        variant="fullscreen"
      />
    );
  }

  if (status === "verifying") {
    return (
      <BrandedLoadingState
        description="Verifying configuration…"
        title="Finalizing setup"
        variant="fullscreen"
      />
    );
  }

  if (status === "onboarding") {
    if (pathname === "/setup") {
      return children;
    }

    return (
      <FullscreenMessage
        description="Querylane needs setup before you can continue."
        title="Redirecting to setup"
      />
    );
  }

  return children;
};
