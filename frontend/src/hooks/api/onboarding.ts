import { type Client, createClient } from "@connectrpc/connect";
import { useTransport } from "@connectrpc/connect-query";
import {
  type UseMutationOptions as TanStackUseMutationOptions,
  useMutation as useTanStackMutation,
} from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { isAlreadyConfigured, toConnectError } from "@/lib/rpc/connect-errors";
import {
  consumeSetupStreamWithProgress,
  consumeWatchStreamWithProgress,
  createSetupStreamFailureError,
  type StepProgressCallback,
} from "@/lib/setup/requests";
import { handleAsyncAction } from "@/lib/ui-action";
import {
  OnboardingService,
  type SetupAppDatabaseRequest,
} from "@/protogen/querylane/console/v1alpha1/onboarding_pb";

const WATCH_RETRY_BACKOFF_INITIAL_MS = 500;
const WATCH_RETRY_BACKOFF_SECOND_MS = 1000;
const WATCH_RETRY_BACKOFF_THIRD_MS = 2000;

const WATCH_RETRY_BACKOFF_MS = [
  WATCH_RETRY_BACKOFF_INITIAL_MS,
  WATCH_RETRY_BACKOFF_SECOND_MS,
  WATCH_RETRY_BACKOFF_THIRD_MS,
] as const;

function toError(error: unknown) {
  if (error instanceof Error) {
    return error;
  }

  return new Error("Onboarding request failed");
}

async function waitForRetry(ms: number, signal: AbortSignal) {
  if (signal.aborted) {
    return;
  }

  const delay: PromiseWithResolvers<void> = Promise.withResolvers();

  function finish() {
    delay.resolve();
  }

  const timer = setTimeout(finish, ms);

  signal.addEventListener("abort", finish, { once: true });

  try {
    await delay.promise;
  } finally {
    clearTimeout(timer);

    signal.removeEventListener("abort", finish);
  }
}

interface SetupAppDatabaseMutationVariables {
  request: SetupAppDatabaseRequest;
  signal?: AbortSignal;
}

interface UseSetupAppDatabaseMutationOptions
  extends Omit<
    TanStackUseMutationOptions<void, Error, SetupAppDatabaseMutationVariables>,
    "mutationFn"
  > {
  onProgress?: StepProgressCallback;
}

type WatchErrorReason = "failed_step" | "stream_error";

interface UseWatchConfigChangesOptions {
  enabled: boolean;
  onComplete?: () => void;
  onError?: (error: Error, reason: WatchErrorReason) => void;
  onProgress?: StepProgressCallback;
}

interface UseWatchConfigChangesResult {
  isRunning: boolean;
  manualRetryRequired: boolean;
  retry: () => Promise<void>;
  retryPending: boolean;
}

interface WatchStreamRunOptions {
  controller: AbortController;
  isCancelled: () => boolean;
  onboardingStreamingClient: Client<typeof OnboardingService>;
  onComplete?: () => void;
  onError?: (error: Error, reason: WatchErrorReason) => void;
  onProgress?: StepProgressCallback;
  setManualRetryRequired: (required: boolean) => void;
}

async function runWatchStreamWithRetries(options: WatchStreamRunOptions) {
  await runWatchAttempt(options, 0);
}

async function runWatchAttempt(
  options: WatchStreamRunOptions,
  attempt: number
) {
  const {
    onboardingStreamingClient,
    controller,
    isCancelled,
    onComplete,
    onError,
    onProgress,
    setManualRetryRequired,
  } = options;

  if (isCancelled()) {
    return;
  }

  try {
    const setupFailedMessage = await consumeWatchStreamWithProgress(
      onboardingStreamingClient.watchConfigChanges(
        {},
        {
          signal: controller.signal,
          timeoutMs: 0,
        }
      ),
      (event) => {
        if (!isCancelled()) {
          onProgress?.(event);
        }
      }
    );

    if (isCancelled()) {
      return;
    }

    if (setupFailedMessage) {
      onError?.(
        createSetupStreamFailureError(setupFailedMessage),
        "failed_step"
      );

      return;
    }

    onComplete?.();
  } catch (error) {
    if (isCancelled()) {
      return;
    }

    if (isAlreadyConfigured(toConnectError(error))) {
      onComplete?.();

      return;
    }

    const waitMs = WATCH_RETRY_BACKOFF_MS[attempt];

    if (waitMs !== undefined) {
      await waitForRetry(waitMs, controller.signal);

      await runWatchAttempt(options, attempt + 1);

      return;
    }

    setManualRetryRequired(true);

    onError?.(toError(error), "stream_error");
  }
}

function useSetupAppDatabaseMutation(
  options?: UseSetupAppDatabaseMutationOptions
) {
  const onboardingStreamingClient = createClient(
    OnboardingService,
    useTransport()
  );

  return useTanStackMutation({
    ...options,
    meta: {
      ...options?.meta,
      appErrorSurface: "silent",
    },
    mutationFn: async ({
      request,
      signal,
    }: SetupAppDatabaseMutationVariables) => {
      const setupFailedMessage = await consumeSetupStreamWithProgress(
        onboardingStreamingClient.setupAppDatabase(
          request,
          signal === undefined ? { timeoutMs: 0 } : { signal, timeoutMs: 0 }
        ),
        (event) => options?.onProgress?.(event)
      );

      if (setupFailedMessage) {
        throw createSetupStreamFailureError(setupFailedMessage);
      }
    },
  });
}

function useWatchConfigChanges({
  enabled,
  onComplete,
  onError,
  onProgress,
}: UseWatchConfigChangesOptions) {
  const transport = useTransport();

  const [run, setRun] = useState({
    enabled,
    tick: 0,
    retryPending: false,
    isRunning: enabled,
    manualRetryRequired: false,
  });

  const [retryTick, setRetryTick] = useState(0);

  if (run.enabled !== enabled || run.tick !== retryTick) {
    setRun({
      enabled,
      tick: retryTick,
      retryPending: enabled && retryTick !== run.tick,
      isRunning: enabled,
      manualRetryRequired: false,
    });
  }

  const { isRunning, manualRetryRequired, retryPending } = run;

  const setManualRetryRequired = useEffectEvent((required: boolean) => {
    setRun((current) => ({ ...current, manualRetryRequired: required }));
  });

  const retryTickRef = useRef(retryTick);
  const retryRef = useRef<PromiseWithResolvers<void> | null>(null);

  const settleRetry = useEffectEvent(() => {
    const pending = retryRef.current;

    if (pending) {
      retryRef.current = null;

      setRun((current) => ({ ...current, retryPending: false }));

      pending.resolve();
    }
  });

  useEffect(
    function releaseRetryOnStop() {
      if (!enabled) {
        return undefined;
      }

      return (() => {
        retryRef.current?.resolve();

        retryRef.current = null;
      }) satisfies (() => void) | undefined;
    },
    [enabled]
  );

  const handleComplete = useEffectEvent(() => onComplete?.());

  const handleError = useEffectEvent((error: Error, reason: WatchErrorReason) =>
    onError?.(error, reason)
  );

  const handleProgress = useEffectEvent(
    (event: Parameters<StepProgressCallback>[0]) => onProgress?.(event)
  );

  const retry = () => {
    if (!enabled) {
      return Promise.resolve();
    }

    if (retryRef.current) {
      return retryRef.current.promise;
    }

    const pending: PromiseWithResolvers<void> = Promise.withResolvers();

    retryRef.current = pending;

    setRetryTick((prev) => prev + 1);

    return pending.promise;
  };

  useEffect(() => {
    retryTickRef.current = retryTick;
  }, [retryTick]);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    const controller = new AbortController();
    const runId = retryTick;

    handleAsyncAction(() =>
      runWatchStreamWithRetries({
        controller,
        isCancelled: () => controller.signal.aborted,
        onboardingStreamingClient: createClient(OnboardingService, transport),
        onComplete: () => {
          settleRetry();

          handleComplete();
        },
        onError: (error, reason) => {
          settleRetry();

          handleError(error, reason);
        },
        onProgress: (event) => {
          settleRetry();

          handleProgress(event);
        },
        setManualRetryRequired,
      })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) {
            setManualRetryRequired(true);

            settleRetry();

            handleError(toError(error), "stream_error");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted && runId === retryTickRef.current) {
            setRun((current) => ({ ...current, isRunning: false }));
          }
        })
    )();

    return (() => {
      controller.abort();
    }) satisfies (() => void) | undefined;
  }, [enabled, retryTick, transport]);

  return {
    isRunning,
    manualRetryRequired,
    retry,
    retryPending,
  } satisfies UseWatchConfigChangesResult;
}

export type { SetupAppDatabaseMutationVariables, WatchErrorReason };

export { useSetupAppDatabaseMutation, useWatchConfigChanges };
