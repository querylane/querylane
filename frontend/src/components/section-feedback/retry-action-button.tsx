"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Spinner } from "@/components/ui/feedback/spinner";
import { Button } from "@/components/ui/querylane/buttons/button";
import { useMinimumSpin } from "@/hooks/use-minimum-spin";
import { isNonEmptyString } from "@/lib/value-guards";

interface RetryActionButtonProps {
  className?: string;
  label: string;
  onRetry: () => Promise<unknown> | undefined;
  pendingLabel?: string;
  presentation?: React.ComponentProps<typeof Button>["presentation"];
  size?: React.ComponentProps<typeof Button>["size"];
  variant?: React.ComponentProps<typeof Button>["variant"];
}

export const RetryActionButton = ({
  className,
  presentation,
  label,
  onRetry,
  pendingLabel = "Retrying…",
  size = "sm",
  variant = "default",
}: RetryActionButtonProps) => {
  const [retryPending, setRetryPending] = useState(false);
  const showPending = useMinimumSpin(retryPending);
  const [retryError, setRetryError] = useState<string | null>(null);
  const retryErrorId = useId();
  const mountedRef = useRef<boolean>(true);
  const buttonLabel = showPending ? pendingLabel : label;

  const trackMountedState = function trackMountedState() {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  };

  useEffect(trackMountedState, []);

  const handleRetry = async () => {
    if (retryPending) {
      return;
    }

    setRetryPending(true);

    setRetryError(null);

    try {
      await onRetry();
    } catch {
      if (mountedRef.current) {
        setRetryError(
          "Retry failed. Review the error details or try again in a moment."
        );
      }
    }

    if (mountedRef.current) {
      setRetryPending(false);
    }
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        aria-describedby={
          isNonEmptyString(retryError) ? retryErrorId : undefined
        }
        className={className}
        disabled={showPending}
        onClick={handleRetry}
        presentation={presentation}
        size={size}
        variant={variant}
      >
        {showPending ? (
          <Spinner aria-hidden="true" className="size-4" />
        ) : (
          <RefreshCw className="size-4" />
        )}
        {buttonLabel}
      </Button>
      {retryError === null ? null : (
        <span
          className="text-xs text-destructive"
          id={retryErrorId}
          role="alert"
        >
          {retryError}
        </span>
      )}
    </span>
  );
};
