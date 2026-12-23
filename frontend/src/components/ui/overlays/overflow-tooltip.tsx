import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";
import { useState } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";

const DEFAULT_TOOLTIP_CLASS_NAME =
  "max-w-[min(var(--container-lg),var(--available-width))] wrap-anywhere whitespace-pre-wrap";

const isElementOverflowing = (element: HTMLElement) => {
  const hasHorizontalOverflow = element.scrollWidth - element.clientWidth > 1;
  const hasVerticalOverflow = element.scrollHeight - element.clientHeight > 1;

  return hasHorizontalOverflow || hasVerticalOverflow;
};

const trackOverflow = (
  element: HTMLSpanElement,
  onChange: (overflowing: boolean) => void
) => {
  const updateOverflow = () => {
    onChange(isElementOverflowing(element));
  };

  updateOverflow();

  const observer =
    typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver(updateOverflow);

  observer?.observe(element);

  return observer === undefined
    ? undefined
    : () => {
        observer.disconnect();
      };
};

interface OverflowTooltipProps extends ComponentProps<"span"> {
  forceTooltip?: boolean;
  tooltipClassName?: string;
  tooltipContent?: ReactNode;
  tooltipProps?: Omit<
    ComponentProps<typeof TooltipContent>,
    "children" | "className"
  >;
}

const OverflowTooltip = ({
  children,
  className,
  forceTooltip = false,
  tooltipClassName,
  tooltipContent,
  tooltipProps,
  ...props
}: OverflowTooltipProps) => {
  const [isOverflowing, setIsOverflowing] = useState(false);

  const observeOverflow = (element: HTMLSpanElement | null) =>
    element === null ? undefined : trackOverflow(element, setIsOverflowing);

  const content = tooltipContent ?? children;

  const hasTooltipContent =
    content !== null && content !== undefined && content !== false;

  const trigger = (
    <span className={cn("min-w-0", className)} ref={observeOverflow} {...props}>
      {children}
    </span>
  );

  if (!(hasTooltipContent && (forceTooltip || isOverflowing))) {
    return trigger;
  }

  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={typeof children === "string" ? children : undefined}
        render={trigger}
      />
      <TooltipContent
        className={cn(DEFAULT_TOOLTIP_CLASS_NAME, tooltipClassName)}
        {...tooltipProps}
      >
        {content}
      </TooltipContent>
    </Tooltip>
  );
};

export { OverflowTooltip };
