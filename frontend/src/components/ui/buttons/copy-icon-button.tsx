import { Check, Copy, TriangleExclamationPoint } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/buttons/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";

const COPY_FEEDBACK_TIMEOUT_MS = 1500;

type CopyState = "copied" | "failed" | "idle";

interface CopyIconButtonProps {
  ariaLabel: string;
  children?: ReactNode;
  className?: string;
  copiedLabel?: string;
  size?: "icon-xs" | "icon-sm" | "icon" | "sm";
  value: string;
  variant?: "ghost" | "outline";
}

const copyText = async (value: string) => {
  try {
    await globalThis.navigator.clipboard.writeText(value);

    return true;
  } catch {
    return false;
  }
};

const copyLabel = (
  state: CopyState,
  labels: { ariaLabel: string; copiedLabel: string }
) => {
  if (state === "copied") {
    return labels.copiedLabel;
  }

  return state === "failed" ? "Copy failed" : labels.ariaLabel;
};

const CopyIconButton = ({
  ariaLabel,
  children,
  className,
  copiedLabel = "Copied",
  size = "icon-xs",
  value,
  variant = "ghost",
}: CopyIconButtonProps) => {
  const [copyState, setCopyState] = useState<CopyState>("idle");

  const resetCopyFeedback = function resetCopyFeedback() {
    const timeout =
      copyState === "idle"
        ? undefined
        : globalThis.setTimeout(() => {
            setCopyState("idle");
          }, COPY_FEEDBACK_TIMEOUT_MS);

    return timeout === undefined
      ? undefined
      : () => {
          globalThis.clearTimeout(timeout);
        };
  };

  useEffect(resetCopyFeedback, [copyState]);

  const handleCopyText = async () => {
    const copied = await copyText(value);

    setCopyState(copied ? "copied" : "failed");
  };

  const stateLabel = copyLabel(copyState, { ariaLabel, copiedLabel });
  const hasChildren = Boolean(children);
  const tooltipAlign = hasChildren ? "center" : "end";

  const FeedbackIcon =
    copyState === "copied" ? Check : TriangleExclamationPoint;

  const content =
    copyState === "idle" ? (
      (children ?? <Copy className="size-3" />)
    ) : (
      <>
        <FeedbackIcon
          className={
            copyState === "copied"
              ? "size-3 text-success"
              : "size-3 text-destructive"
          }
        />
        {hasChildren ? stateLabel : null}
      </>
    );

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={stateLabel}
            className={className}
            data-copy-state={copyState}
            onClick={handleCopyText}
            size={size}
            type="button"
            variant={variant}
          />
        }
      >
        {content}
      </TooltipTrigger>
      <TooltipContent align={tooltipAlign}>{stateLabel}</TooltipContent>
    </Tooltip>
  );
};

export { CopyIconButton };
