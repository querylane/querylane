"use client";

import { Info } from "lucide-react";
import { Card, CardContent } from "@/components/querylane-ui/content/card/card";
import { Progress } from "@/components/querylane-ui/feedback/progress";
import { OverflowTooltip } from "@/components/querylane-ui/overlays/overflow-tooltip";
import { CopyIconButton } from "@/components/ui/buttons/copy-icon-button";
import { Spinner } from "@/components/ui/feedback/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import { cn } from "@/lib/utils";
import { isNonEmptyString } from "@/lib/value-guards";

interface SummaryCardProps {
  label: string;
  value: React.ReactNode;
}

function SummaryCard({ label, value }: SummaryCardProps) {
  return (
    <Card className="h-16" presentation="bordered" size="sm">
      <CardContent
        className="flex h-full flex-col justify-center"
        presentation="metric"
      >
        <p className="text-xs tracking-wide text-muted-foreground uppercase">
          {label}
        </p>
        <div className="flex min-h-6 items-center text-base font-semibold">
          {value}
        </div>
      </CardContent>
    </Card>
  );
}

function SummaryCountValue({
  count,
  error,
  isPending,
  isUnavailable = false,
}: {
  count: number;
  error?: unknown;
  isPending: boolean;
  isUnavailable?: boolean | undefined;
}) {
  if (Boolean(error) || isUnavailable) {
    return "—";
  }

  if (isPending) {
    return (
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        <span>Loading…</span>
      </span>
    );
  }

  return count.toLocaleString();
}

function InstanceStatsBar({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string | undefined;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 divide-x divide-border overflow-hidden rounded-lg border border-border lg:grid-cols-4",
        className
      )}
    >
      {children}
    </div>
  );
}

function InstanceStatItem({
  children,
  hint,
  label,
  progress,
  suffix,
}: {
  children: React.ReactNode;
  /** Optional plain-language explanation shown in a tooltip on the label. */
  hint?: string | undefined;
  label: string;
  progress?: number | undefined;
  suffix?: string | undefined;
}) {
  return (
    <div className="relative flex min-h-24 flex-col px-4 pt-3.5 pb-8">
      <div className="relative flex flex-col gap-1">
        {isNonEmptyString(hint) ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <span className="flex w-fit cursor-help items-center gap-1 text-xs text-muted-foreground">
                  {label}
                  <Info aria-hidden="true" className="size-3 opacity-60" />
                </span>
              }
            />
            <TooltipContent className="max-w-xs">{hint}</TooltipContent>
          </Tooltip>
        ) : (
          <span className="text-xs text-muted-foreground">{label}</span>
        )}
        <div className="flex min-h-7 items-baseline gap-1.5">
          {children}
          {isNonEmptyString(suffix) ? (
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {suffix}
            </span>
          ) : null}
        </div>
        {progress === undefined ? null : (
          <Progress aria-label={label} density="compact" value={progress} />
        )}
      </div>
    </div>
  );
}

function CopyableHost({ host, port }: { host: string; port?: number }) {
  const fullHost =
    typeof port === "number" && port !== 0 && !Number.isNaN(port)
      ? `${host}:${port}`
      : host;

  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1">
      <OverflowTooltip
        className="max-w-[min(18rem,calc(100vw-6rem))] min-w-0"
        forceTooltip={true}
        presentation="metric"
        tooltipContent={fullHost}
      >
        {fullHost}
      </OverflowTooltip>
      <CopyIconButton
        ariaLabel="Copy host address"
        size="icon-xs"
        value={fullHost}
      />
    </span>
  );
}

export {
  CopyableHost,
  InstanceStatItem,
  InstanceStatsBar,
  SummaryCard,
  SummaryCountValue,
};
