import { LockKeyhole } from "lucide-react";
import type {
  ActivitySessionRow,
  ActivityStat,
  BlockingChain,
} from "@/components/console-pages/instance/activity/activity-view-types";
import {
  InstanceStatItem,
  InstanceStatsBar,
} from "@/components/console-pages/layout/summary-stats";
import { Badge } from "@/components/querylane-ui/content/badge";
import { Card, CardContent } from "@/components/querylane-ui/content/card/card";
import {
  CardHeader,
  CardTitle,
} from "@/components/querylane-ui/content/card/heading";
import { WarningBadge } from "@/components/querylane-ui/feedback/warning-badge";
import { SqlCodeBlock } from "@/components/querylane-ui/syntax/sql-code-block";
import { cn } from "@/lib/utils";
import type { ConnectionActivityHealth } from "@/protogen/querylane/console/v1alpha1/instance_pb";

function ActivityStatValue({ tone, value }: ActivityStat) {
  return (
    <span
      className={cn(
        "font-mono text-xl font-bold tracking-tight tabular-nums",
        tone === "warning" && "text-warning-600 dark:text-warning-400",
        tone === "danger" && "text-destructive"
      )}
    >
      {value}
    </span>
  );
}

const UTILIZATION_PERCENT_SCALE = 100;

function ActivityStatsBar({
  activity,
  hasActivity,
  stats,
}: {
  activity: ConnectionActivityHealth | undefined;
  hasActivity: boolean;
  stats: ActivityStat[];
}) {
  const utilization = hasActivity
    ? Math.round((activity?.utilizationRatio ?? 0) * UTILIZATION_PERCENT_SCALE)
    : undefined;

  return (
    <InstanceStatsBar className="sm:grid-cols-3 lg:grid-cols-6">
      <InstanceStatItem
        hint="How many backends are connected, out of max_connections. It counts background processes too, so it can be higher than the sessions in the table."
        label="Connections"
        progress={utilization}
        suffix={
          hasActivity
            ? `/ ${(activity?.maxConnections ?? 0).toLocaleString()}`
            : undefined
        }
      >
        <span className="font-mono text-xl font-bold tracking-tight tabular-nums">
          {hasActivity
            ? (activity?.totalConnections ?? 0).toLocaleString()
            : "—"}
        </span>
      </InstanceStatItem>
      {stats.map((stat) => (
        <InstanceStatItem hint={stat.hint} key={stat.label} label={stat.label}>
          <ActivityStatValue {...stat} />
        </InstanceStatItem>
      ))}
    </InstanceStatsBar>
  );
}

function ActivityStateBadge({ row }: { row: ActivitySessionRow }) {
  return (
    <Badge presentation="activity" tone={row.stateTone} variant="secondary">
      {row.state}
    </Badge>
  );
}

function BlockedSessionRow({ row }: { row: ActivitySessionRow }) {
  return (
    <div className="mt-2 ml-4 flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2">
      <Badge variant="outline">waiting · pid {row.pid}</Badge>
      <div className="min-w-0 flex-1">
        <SqlCodeBlock
          copyable={false}
          presentation="compact"
          sql={row.query}
          variant="inline"
        />
      </div>
      <span className="shrink-0 font-mono text-xs text-warning-700 tabular-nums dark:text-warning-300">
        waiting {row.duration}
      </span>
    </div>
  );
}

function BlockingChainGroup({ chain }: { chain: BlockingChain }) {
  if (!chain.blocker) {
    return (
      <div className="rounded-lg border border-border p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">
            blocker unavailable · pid {chain.blockerPid}
          </Badge>
          <span className="text-sm text-muted-foreground">
            The blocking session is not in the list above.
          </span>
        </div>
        {chain.blocked.map((row) => (
          <BlockedSessionRow key={row.pid} row={row} />
        ))}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">blocker · pid {chain.blocker.pid}</Badge>
        <span className="font-mono text-xs text-muted-foreground">
          {chain.blocker.user} · {chain.blocker.app} · {chain.blocker.state}{" "}
          {chain.blocker.duration}
        </span>
      </div>
      <SqlCodeBlock
        className="mt-2"
        copyable={false}
        presentation="compact"
        sql={chain.blocker.query}
        wrap={true}
      />
      {chain.blocked.map((row) => (
        <BlockedSessionRow key={row.pid} row={row} />
      ))}
    </div>
  );
}

function BlockingChainCard({ chains }: { chains: BlockingChain[] }) {
  const waitingCount = chains.reduce(
    (total, chain) => total + chain.blocked.length,
    0
  );

  return (
    <Card size="sm">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <LockKeyhole className="size-4 text-warning-600 dark:text-warning-400" />
          <CardTitle>Blocking chains</CardTitle>
          <WarningBadge>
            {chains.length.toLocaleString()}{" "}
            {chains.length === 1 ? "chain" : "chains"} ·{" "}
            {waitingCount.toLocaleString()} waiting
          </WarningBadge>
        </div>
      </CardHeader>
      <CardContent className="grid" presentation="tight-row">
        {chains.map((chain) => (
          <BlockingChainGroup chain={chain} key={chain.blockerPid} />
        ))}
      </CardContent>
    </Card>
  );
}

export { ActivityStateBadge, ActivityStatsBar, BlockingChainCard };
