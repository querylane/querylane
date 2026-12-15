import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { ReactNode } from "react";
import {
  OverviewCard,
  OverviewCardBody,
} from "@/components/console-pages/layout/overview-kit";
import type {
  DeltaPolarity,
  StatusTone,
} from "@/components/console-pages/layout/overview-kit-classes";
import { TrendSparkline } from "@/components/console-pages/layout/stat-strip";
import type { FormattedTrend } from "@/lib/metrics/trend";
import { isNonEmptyString } from "@/lib/value-guards";

const MIN_SPARKLINE_POINTS = 2;

const PERCENT = 100;

const DeltaChip = ({
  polarity = "neutral",
  suffix,
  trend,
}: {
  polarity?: DeltaPolarity;
  suffix?: string | undefined;
  trend: FormattedTrend;
}) => {
  let tone: "bad" | "good" | "neutral" = "neutral";

  if (trend.direction !== "flat" && polarity !== "neutral") {
    const rising = trend.direction === "up";

    tone = rising === (polarity === "higher-is-better") ? "good" : "bad";
  }

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums",
        tone === "good" && "bg-success/10 text-success",
        tone === "bad" && "bg-destructive/10 text-destructive",
        tone === "neutral" && "bg-muted text-muted-foreground"
      )}
    >
      {trend.direction === "up" ? (
        <ArrowUp aria-hidden="true" className="size-3" />
      ) : null}
      {trend.direction === "down" ? (
        <ArrowDown aria-hidden="true" className="size-3" />
      ) : null}
      {trend.label}
      {isNonEmptyString(suffix) ? (
        <span className="font-normal opacity-70"> {suffix}</span>
      ) : null}
    </span>
  );
};

const StatusChip = ({
  children,
  tone,
}: {
  children: ReactNode;
  tone: StatusTone;
}) => (
  <span
    className={cn(
      "inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium",
      tone === "ok" && "bg-success/10 text-success",
      tone === "warning" &&
        "bg-warning-500/10 text-warning-700 dark:text-warning-300",
      tone === "error" && "bg-destructive/10 text-destructive",
      tone === "muted" && "bg-muted text-muted-foreground"
    )}
  >
    {children}
  </span>
);

const InlineMeter = ({
  className,
  fillClassName = "bg-chart-1",
  max,
  value,
}: {
  className?: string;
  fillClassName?: string;
  max: number;
  value: number;
}) => {
  const share = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "block h-1.5 overflow-hidden rounded-full bg-muted",
        className
      )}
    >
      <span
        className={cn("block h-full w-(--meter) rounded-full", fillClassName)}
        style={{ "--meter": `${share * PERCENT}%` }}
      />
    </span>
  );
};

const KpiTile = ({
  caption,
  className,
  delta,
  icon: Icon,
  label,
  notice,
  sparklineValues,
  value,
}: {
  caption?: ReactNode;
  className?: string;
  delta?: ReactNode;
  icon: LucideIcon;
  label: string;
  notice?: ReactNode;
  sparklineValues?: number[] | undefined;
  value: ReactNode;
}) => {
  const hasNotice = Boolean(notice);
  const hasCaption = Boolean(caption);

  const hasSparkline =
    sparklineValues !== undefined &&
    sparklineValues.length >= MIN_SPARKLINE_POINTS &&
    Math.max(...sparklineValues) !== Math.min(...sparklineValues);

  return (
    <OverviewCard className={className} density="tight">
      <OverviewCardBody className="flex items-center justify-between gap-2">
        <span className="text-(length:--text-caption) text-muted-foreground">
          {label}
        </span>
        <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
      </OverviewCardBody>
      <OverviewCardBody className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-2xl leading-7 font-semibold tracking-tight text-foreground tabular-nums">
          {value}
        </span>
        {delta}
      </OverviewCardBody>
      {hasNotice || hasCaption ? (
        <OverviewCardBody>
          {hasNotice ? (
            <span className="text-xs leading-snug text-warning-600 dark:text-warning-400">
              {notice}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">{caption}</span>
          )}
        </OverviewCardBody>
      ) : null}
      {hasSparkline ? (
        <div
          aria-hidden="true"
          className="mt-auto -mb-(--card-spacing) h-9 overflow-hidden"
        >
          <TrendSparkline values={sparklineValues} />
        </div>
      ) : null}
    </OverviewCard>
  );
};

const ValueSkeleton = ({ className }: { className?: string }) => (
  <span className="inline-flex h-7 items-center">
    <span
      aria-hidden="true"
      className={cn(
        "block h-5 w-20 animate-pulse rounded-md bg-muted motion-reduce:animate-none",
        className
      )}
    />
    <span className="sr-only">Loading</span>
  </span>
);

export { DeltaChip, InlineMeter, KpiTile, StatusChip, ValueSkeleton };
