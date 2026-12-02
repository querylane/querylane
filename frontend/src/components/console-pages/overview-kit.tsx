import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type {
  DeltaPolarity,
  StatusTone,
} from "@/components/console-pages/overview-kit-classes";
import { TrendSparkline } from "@/components/console-pages/stat-strip";
import { Card } from "@/components/querylane-ui/card";
import type { FormattedTrend } from "@/lib/metrics";
import { cn } from "@/lib/utils";
import { isNonEmptyString } from "@/lib/value-guards";

/**
 * The overview kit: one card language shared by the instance and database
 * overview pages. Cards are separate soft tiles on a grid (16px inset,
 * rounded-2xl), headed by an icon + sentence-case title with quiet meta on
 * the right. Numbers are Geist sans with tabular figures; Geist Mono is kept
 * for identifiers (schema.table, host:port, SQL).
 */

const MIN_SPARKLINE_POINTS = 2;
const PERCENT = 100;

function OverviewCard({
  className,
  density = "default",
  ...props
}: Omit<ComponentProps<typeof Card>, "presentation" | "size"> & {
  density?: "default" | "tight";
}) {
  return (
    <Card
      className={className}
      presentation={density === "tight" ? "overview-tight" : "overview"}
      size="sm"
      {...props}
    />
  );
}

function OverviewCardHeader({
  action,
  icon: Icon,
  meta,
  title,
}: {
  action?: ReactNode;
  icon: LucideIcon;
  meta?: ReactNode;
  title: ReactNode;
}) {
  return (
    <div className="flex min-h-6 items-center gap-2 px-(--card-spacing)">
      <Icon
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground"
      />
      <h2 className="min-w-0 truncate text-sm font-medium tracking-tight text-foreground">
        {title}
      </h2>
      {meta === undefined || meta === null ? null : (
        <span className="ml-auto shrink-0 text-(length:--text-caption) text-muted-foreground tabular-nums">
          {meta}
        </span>
      )}
      {action === undefined || action === null ? null : (
        <div
          className={cn(
            "flex shrink-0 items-center gap-2",
            meta === undefined || meta === null ? "ml-auto" : null
          )}
        >
          {action}
        </div>
      )}
    </div>
  );
}

function OverviewCardBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("min-w-0 px-(--card-spacing)", className)} {...props} />
  );
}

function OverviewFooterLinkContent({
  children,
  meta,
}: {
  children: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <>
      <span className="font-medium text-foreground">{children}</span>
      <span className="flex items-center gap-2">
        {meta}
        <ChevronRight
          aria-hidden="true"
          className="size-4 transition-transform group-hover/footer:translate-x-0.5"
        />
      </span>
    </>
  );
}

/**
 * A period-over-period change. Coloured by meaning, not by sign: a rising
 * cache hit ratio is good, rising dead tuples is bad, rising traffic is just
 * information. Callers render it only when a real comparison exists.
 */
function DeltaChip({
  polarity = "neutral",
  suffix,
  trend,
}: {
  polarity?: DeltaPolarity;
  suffix?: string | undefined;
  trend: FormattedTrend;
}) {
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
}

function StatusChip({
  children,
  tone,
}: {
  children: ReactNode;
  tone: StatusTone;
}) {
  return (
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
}

/** A thin proportional bar; `value` is drawn relative to `max`. */
function InlineMeter({
  className,
  fillClassName = "bg-chart-1",
  max,
  value,
}: {
  className?: string;
  fillClassName?: string;
  max: number;
  value: number;
}) {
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
}

/**
 * A headline number: label + icon, the value with its change on the same
 * baseline, a caption (or a probe-failure notice in its place), and an
 * optional trend band along the bottom edge — never beside the value.
 */
function KpiTile({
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
}) {
  // A flat series carries no trend; drawing it reads as a stray border.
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
      {Boolean(notice) || Boolean(caption) ? (
        <OverviewCardBody>
          {Boolean(notice) ? (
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
}

/** Placeholder for a value that is still loading; same line box as a value. */
function ValueSkeleton({ className }: { className?: string }) {
  return (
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
}

export {
  DeltaChip,
  InlineMeter,
  KpiTile,
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
  OverviewFooterLinkContent,
  StatusChip,
  ValueSkeleton,
};
