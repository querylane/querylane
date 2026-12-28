import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { Lock, Timer, Users } from "lucide-react";
import { ApplicationBreakdown } from "@/components/console-pages/instance/overview/application-ledger";
import {
  CONNECTION_STATES,
  MAX_APPLICATION_ROWS,
} from "@/components/console-pages/instance/overview/connection-metrics";
import { StatusChip } from "@/components/console-pages/layout/metric-display";
import {
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
  OverviewFooterLinkContent,
} from "@/components/console-pages/layout/overview-kit";
import { OVERVIEW_FOOTER_LINK_CLASS } from "@/components/console-pages/layout/overview-kit-classes";
import { EmptyState } from "@/components/section-feedback/empty-state";
import { formatElapsedDuration } from "@/lib/metrics/format";
import type { ConnectionActivityHealth } from "@/protogen/querylane/console/v1alpha1/instance_pb";

interface InstanceConnectionsCardProps {
  activity: ConnectionActivityHealth | undefined;
  className?: string;
  instanceId: string;
  isPending: boolean;
}

const PERCENT = 100;

const MS_PER_SECOND = 1000;

const widthPercent = (count: number, denominator: number) =>
  denominator <= 0 ? "0%" : `${(count / denominator) * PERCENT}%`;

const CAPACITY_WARNING_RATIO = 0.8;

const CAPACITY_CRITICAL_RATIO = 0.9;

const capacityTone = (ratio: number) => {
  if (ratio >= CAPACITY_CRITICAL_RATIO) {
    return "error";
  }

  return ratio >= CAPACITY_WARNING_RATIO ? "warning" : "muted";
};

const CapacityLine = ({ activity }: { activity: ConnectionActivityHealth }) => {
  const { maxConnections, totalConnections } = activity;
  const ratio = maxConnections > 0 ? totalConnections / maxConnections : 0;
  const free = Math.max(0, maxConnections - totalConnections);
  const label = `${totalConnections} of ${maxConnections} connections in use`;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-baseline gap-1.5 tabular-nums">
          <span className="text-2xl leading-7 font-semibold tracking-tight text-foreground">
            {totalConnections.toLocaleString()}
          </span>
          <span className="text-base font-medium text-muted-foreground">
            / {maxConnections.toLocaleString()}
          </span>
        </span>
        <StatusChip tone={capacityTone(ratio)}>
          {Math.round(ratio * PERCENT)}% of max
        </StatusChip>
      </div>
      <meter
        aria-label={label}
        className="sr-only"
        max={Math.max(1, maxConnections)}
        value={totalConnections}
      />
      <div
        aria-hidden="true"
        className="flex h-2 gap-px overflow-hidden rounded-full bg-muted"
      >
        {CONNECTION_STATES.map((state) => (
          <span
            className={cn(
              "h-full w-(--connection-share) first:rounded-l-full",
              state.className
            )}
            key={state.key}
            style={{
              "--connection-share": widthPercent(
                activity[state.key],
                maxConnections
              ),
            }}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">
        {free === 0
          ? "No connections left: new clients will be refused"
          : `${free.toLocaleString()} left before max_connections`}
      </p>
    </div>
  );
};

interface ActivitySignal {
  icon: typeof Lock;
  key: string;
  text: string;
  toneClassName: string;
}

const collectSignals = (activity: ConnectionActivityHealth) => {
  const signals: ActivitySignal[] = [];

  const waiting = activity.waitingForLockConnections;

  if (waiting > 0) {
    signals.push({
      icon: Lock,
      key: "waiting",
      text:
        waiting === 1
          ? "1 connection waiting on a lock"
          : `${waiting} connections waiting on locks`,
      toneClassName: "bg-destructive/8 text-destructive",
    });
  }

  const longRunning = activity.longRunningTransactionConnections;

  if (longRunning > 0) {
    const longest = formatElapsedDuration(
      Number(activity.longestTransactionSeconds) * MS_PER_SECOND
    );

    signals.push({
      icon: Timer,
      key: "long-running",
      text:
        longRunning === 1
          ? `1 transaction open for ${longest}`
          : `${longRunning} long transactions, longest open ${longest}`,
      toneClassName: "bg-chart-4/12 text-chart-4",
    });
  }

  return signals;
};

const ActivitySignals = ({
  activity,
}: {
  activity: ConnectionActivityHealth;
}) => {
  const signals = collectSignals(activity);

  if (signals.length === 0) {
    return null;
  }

  return (
    <ul className="flex flex-col gap-1.5">
      {signals.map((signal) => (
        <li
          className={cn(
            "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium",
            signal.toneClassName
          )}
          key={signal.key}
        >
          <signal.icon aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="text-foreground">{signal.text}</span>
        </li>
      ))}
    </ul>
  );
};

const SessionsFooterLink = ({
  activity,
  instanceId,
}: {
  activity: ConnectionActivityHealth | undefined;
  instanceId: string;
}) => {
  const hidden = activity
    ? Math.max(0, activity.byApplication.length - MAX_APPLICATION_ROWS)
    : 0;

  return (
    <Link
      className={OVERVIEW_FOOTER_LINK_CLASS}
      params={{ instanceId }}
      to="/instances/$instanceId/activity"
    >
      <OverviewFooterLinkContent
        meta={
          hidden > 0 ? (
            <span className="text-xs">
              {hidden} more {hidden === 1 ? "application" : "applications"}
            </span>
          ) : null
        }
      >
        View live sessions
      </OverviewFooterLinkContent>
    </Link>
  );
};

const ConnectionsCardBody = ({
  activity,
  isPending,
}: {
  activity: ConnectionActivityHealth | undefined;
  isPending: boolean;
}) => {
  if (isPending && !activity) {
    return (
      <div className="h-full min-h-40 animate-pulse rounded-lg bg-muted/40 motion-reduce:animate-none" />
    );
  }

  if (!activity) {
    return (
      <EmptyState
        description="The health check did not return connection activity. Refresh to retry; if it keeps failing, the monitoring role may lack access to pg_stat_activity."
        icon={Users}
        title="Connection activity unavailable"
      />
    );
  }

  return (
    <>
      <CapacityLine activity={activity} />
      <ActivitySignals activity={activity} />
      <div className="flex flex-col gap-2">
        <ApplicationBreakdown activity={activity} />
      </div>
    </>
  );
};

const InstanceConnectionsCard = ({
  activity,
  className,
  instanceId,
  isPending,
}: InstanceConnectionsCardProps) => (
  <OverviewCard className={className}>
    <OverviewCardHeader icon={Users} title="Connections" />
    <OverviewCardBody className="flex flex-col gap-4">
      <ConnectionsCardBody activity={activity} isPending={isPending} />
    </OverviewCardBody>
    <SessionsFooterLink activity={activity} instanceId={instanceId} />
  </OverviewCard>
);

export { InstanceConnectionsCard };
