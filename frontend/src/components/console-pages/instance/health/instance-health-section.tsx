"use client";

import { ChevronDown, CircleExclamationPoint, HeartPulse } from "lucide-react";
import type { InstanceRecord } from "@/components/console-pages/instance/configuration/instance-record";
import {
  buildConnectedEndpointRow,
  buildDisconnectedDiagnosticRows,
} from "@/components/console-pages/instance/health/endpoint-diagnostics";
import type {
  HealthRowModel,
  HealthRowTone,
} from "@/components/console-pages/instance/health/health-status";
import { buildLiveHealthRows } from "@/components/console-pages/instance/health/instance-health-rows";
import { StatusChip } from "@/components/console-pages/layout/metric-display";
import {
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
} from "@/components/console-pages/layout/overview-kit";
import type { StatusTone } from "@/components/console-pages/layout/overview-kit-classes";
import { Skeleton } from "@/components/querylane-ui/feedback/skeleton";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/querylane-ui/layout/collapsible";
import type { DbConnectionStatus } from "@/lib/resources/connection-status";
import { cn } from "@/lib/utils";
import type { Status } from "@/protogen/google/rpc/status_pb";
import type {
  InstanceHealth,
  ServerInfo,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

const TONE_DOT_CLASS: Record<HealthRowTone, string> = {
  error: "bg-destructive",
  muted: "bg-muted-foreground/40",
  ok: "bg-success",
  warning: "bg-warning-500",
};

const TONE_SR_LABEL: Record<HealthRowTone, string> = {
  error: "Error",
  muted: "No data",
  ok: "OK",
  warning: "Warning",
};

function InstanceHealthRow({ row }: { row: HealthRowModel }) {
  const detailId = `instance-health-${row.id}-detail`;

  return (
    <li className="list-none">
      <Collapsible
        className="group/health-check"
        data-tone={row.tone}
        presentation="health"
      >
        <CollapsibleTrigger
          aria-controls={detailId}
          className="group/health-row flex w-full items-center text-left"
          presentation="health"
        >
          {row.tone === "error" ? (
            <CircleExclamationPoint
              aria-hidden="true"
              className="size-4 shrink-0 text-destructive"
            />
          ) : (
            <span
              aria-hidden="true"
              className={cn(
                "size-2 shrink-0 rounded-full",
                TONE_DOT_CLASS[row.tone]
              )}
            />
          )}
          <span className="sr-only">{TONE_SR_LABEL[row.tone]}:</span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium text-foreground">
              {row.label}
            </span>
            <span className="truncate text-xs text-muted-foreground group-data-[tone=error]/health-check:text-destructive">
              {row.summary}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground/70 transition-transform group-aria-expanded/health-row:rotate-180 group-data-[tone=error]/health-check:text-destructive/70"
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <dl
            className="grid gap-x-8 gap-y-2 pt-1 pr-2 pb-3 pl-7 group-data-[tone=error]/health-check:pl-9 sm:grid-cols-2 lg:grid-cols-3"
            id={detailId}
          >
            {row.detail.map((entry) => (
              <div className="flex min-w-0 flex-col gap-0.5" key={entry.label}>
                <dt className="text-xs text-muted-foreground group-data-[tone=error]/health-check:text-destructive/80">
                  {entry.label}
                </dt>
                <dd className="min-w-0 [overflow-wrap:anywhere] wrap-break-word text-(length:--text-caption) text-foreground tabular-nums group-data-[tone=error]/health-check:text-destructive">
                  {entry.value}
                </dd>
              </div>
            ))}
          </dl>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

const SKELETON_ROW_KEYS = [
  "connections",
  "replication",
  "stats-access",
  "pg-stat-statements",
  "autovacuum",
] as const;

function HealthRowsSkeleton() {
  return (
    <output aria-label="Loading health checks" className="flex flex-col">
      {SKELETON_ROW_KEYS.map((key) => (
        <div className="flex items-center gap-3 px-2 py-2.5" key={key}>
          <Skeleton className="size-2" presentation="round" />
          <Skeleton className="h-3.5 w-32 sm:w-40" />
          <Skeleton className="h-3.5 max-w-72 flex-1" />
        </div>
      ))}
    </output>
  );
}

function healthSummary(rows: HealthRowModel[]) {
  const errors = rows.filter((row) => row.tone === "error").length;
  const warnings = rows.filter((row) => row.tone === "warning").length;

  if (errors > 0) {
    return {
      label: errors === 1 ? "1 issue" : `${errors} issues`,
      tone: "error",
    } satisfies {
      label: string;
      tone: StatusTone;
    };
  }

  if (warnings > 0) {
    return {
      label: warnings === 1 ? "1 warning" : `${warnings} warnings`,
      tone: "warning",
    } satisfies {
      label: string;
      tone: StatusTone;
    };
  }

  return { label: "All clear", tone: "ok" } satisfies {
    label: string;
    tone: StatusTone;
  };
}

/**
 * Health section for the instance overview page.
 *
 * Connected: status-driven rows from the CheckInstanceHealth RPC (connection confirmation, connections activity,
 * replication, stats access, pg_stat_statements, autovacuum).
 *
 * Disconnected/error: diagnostic rows (TCP, authentication, TLS) derived
 * from stored instance metadata that explain why the instance is down.
 */
function InstanceHealthSection({
  className,
  connectionStatus,
  health,
  healthPartialErrors,
  healthPending,
  instance,
  serverInfo,
}: {
  className?: string;
  connectionStatus: DbConnectionStatus;
  health: InstanceHealth | undefined;
  healthPartialErrors: Status[] | undefined;
  healthPending: boolean;
  instance: InstanceRecord;
  serverInfo?: ServerInfo | undefined;
}) {
  const isConnected = connectionStatus === "connected";
  const showLiveSkeleton = isConnected && healthPending && !health;

  const rows = isConnected
    ? [
        buildConnectedEndpointRow(instance),
        ...buildLiveHealthRows(
          health,
          healthPartialErrors,
          serverInfo?.replicationRole
        ),
      ]
    : buildDisconnectedDiagnosticRows({ connectionStatus, instance });

  const summary = showLiveSkeleton ? null : healthSummary(rows);

  return (
    <section aria-label="Health checks" className={className}>
      <OverviewCard className="h-full">
        <OverviewCardHeader
          action={
            summary ? (
              <StatusChip tone={summary.tone}>{summary.label}</StatusChip>
            ) : null
          }
          icon={HeartPulse}
          title="Health"
        />
        {isConnected ? null : (
          <OverviewCardBody>
            <p className="text-(length:--text-caption) text-muted-foreground">
              Connection diagnostics from the saved configuration and the last
              connection attempt.
            </p>
          </OverviewCardBody>
        )}
        <OverviewCardBody>
          {showLiveSkeleton ? (
            <HealthRowsSkeleton />
          ) : (
            <ul className="-mx-2 grid grid-cols-1 gap-x-6 xl:grid-cols-2">
              {rows.map((row) => (
                <InstanceHealthRow key={row.id} row={row} />
              ))}
            </ul>
          )}
        </OverviewCardBody>
      </OverviewCard>
    </section>
  );
}

export { InstanceHealthSection };
