import { RefreshCw } from "lucide-react";
import { ActivityStateBadge } from "@/components/console-pages/instance/activity/activity-summary";
import type { ActivitySessionRow } from "@/components/console-pages/instance/activity/activity-view-types";
import { presentSessionTimeline } from "@/components/console-pages/instance/activity/session-presentation";
import { Button } from "@/components/querylane-ui/buttons/button";
import { Badge } from "@/components/querylane-ui/content/badge";
import { WarningBadge } from "@/components/querylane-ui/feedback/warning-badge";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/querylane-ui/overlays/sheet/layout";
import { SqlCodeBlock } from "@/components/querylane-ui/syntax/sql-code-block";
import { CopyIconButton } from "@/components/ui/buttons/copy-icon-button";
import { useMinimumSpin } from "@/hooks/use-minimum-spin";
import { cn } from "@/lib/utils";
import { isNonEmptyString } from "@/lib/value-guards";

function InspectorSectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
      {children}
    </h3>
  );
}

function SessionTimelineList({ row }: { row: ActivitySessionRow }) {
  return (
    <ol className="ml-1 space-y-2.5 border-l border-border pl-4">
      {presentSessionTimeline(row).map((item) => (
        <li
          className="relative flex items-baseline justify-between gap-3"
          key={item.label}
        >
          <span
            aria-hidden="true"
            className="absolute top-1/2 -left-[20.5px] size-2 -translate-y-1/2 rounded-full bg-popover"
          >
            <span
              className={cn(
                "block size-full rounded-full",
                item.hot ? "bg-warning-500" : "bg-border"
              )}
            />
          </span>
          <span className="text-sm text-muted-foreground">{item.label}</span>
          <span
            className={cn(
              "font-mono text-sm tabular-nums",
              item.muted && "text-muted-foreground",
              item.hot && "text-warning-700 dark:text-warning-300"
            )}
          >
            {item.value}
          </span>
        </li>
      ))}
    </ol>
  );
}

function SessionPeerCard({
  caption,
  onSelect,
  row,
}: {
  caption: string;
  onSelect: (pid: number) => void;
  row: ActivitySessionRow;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">
          {caption} · pid {row.pid}
        </Badge>
        <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">
          {row.user} · {row.app} · {row.state} {row.duration}
        </span>
        <Button
          className="ml-auto"
          onClick={() => {
            onSelect(row.pid);
          }}
          size="xs"
          variant="outline"
        >
          Inspect
        </Button>
      </div>
      <div className="opacity-80">
        <SqlCodeBlock
          copyable={false}
          presentation="compact"
          sql={row.query}
          variant="inline"
        />
      </div>
    </div>
  );
}

function SessionWaitEvent({ row }: { row: ActivitySessionRow }) {
  if (row.wait.length === 0) {
    return null;
  }

  return (
    <div className="rounded-lg border border-border p-3">
      <div className="font-mono text-sm">{row.wait}</div>
      {isNonEmptyString(row.waitExplanation) ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {row.waitExplanation}
        </p>
      ) : null}
    </div>
  );
}

function SessionBlocker({
  blocker,
  onSelectSession,
  row,
}: {
  blocker: ActivitySessionRow | null;
  onSelectSession: (pid: number) => void;
  row: ActivitySessionRow;
}) {
  if (row.blockedByPid === 0) {
    return null;
  }

  if (blocker) {
    return (
      <SessionPeerCard
        caption="blocked by"
        onSelect={onSelectSession}
        row={blocker}
      />
    );
  }

  return (
    <div className="rounded-lg border border-border p-3 text-sm text-muted-foreground">
      Blocked by PID {row.blockedByPid}, which is not in the session sample.
    </div>
  );
}

function BlockedSessions({
  onSelectSession,
  victims,
}: {
  onSelectSession: (pid: number) => void;
  victims: ActivitySessionRow[];
}) {
  if (victims.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        This session is blocking{" "}
        {victims.length === 1 ? "1 session" : `${victims.length} sessions`}.
      </p>
      {victims.map((victim) => (
        <SessionPeerCard
          caption="waiting"
          key={victim.pid}
          onSelect={onSelectSession}
          row={victim}
        />
      ))}
    </div>
  );
}

function SessionWaitSection({
  onSelectSession,
  row,
  rows,
}: {
  onSelectSession: (pid: number) => void;
  row: ActivitySessionRow;
  rows: ActivitySessionRow[];
}) {
  const blocker =
    row.blockedByPid > 0
      ? (rows.find((peer) => peer.pid === row.blockedByPid) ?? null)
      : null;

  const victims = rows.filter((peer) => peer.blockedByPid === row.pid);

  if (row.wait.length === 0 && row.blockedByPid === 0 && victims.length === 0) {
    return null;
  }

  return (
    <section className="space-y-2">
      <InspectorSectionTitle>Locks &amp; waits</InspectorSectionTitle>
      <SessionWaitEvent row={row} />
      <SessionBlocker
        blocker={blocker}
        onSelectSession={onSelectSession}
        row={row}
      />
      <BlockedSessions onSelectSession={onSelectSession} victims={victims} />
    </section>
  );
}

function SessionInspector({
  onRefresh,
  onSelectSession,
  refreshing,
  row,
  rows,
}: {
  onRefresh: () => void;
  onSelectSession: (pid: number) => void;
  refreshing: boolean;
  row: ActivitySessionRow;
  rows: ActivitySessionRow[];
}) {
  const isSpinning = useMinimumSpin(refreshing);

  return (
    <>
      <SheetHeader presentation="inspector">
        <div className="flex flex-wrap items-center gap-2">
          <SheetTitle presentation="query">Session {row.pid}</SheetTitle>
          <CopyIconButton
            ariaLabel="Copy PID"
            size="icon-xs"
            value={String(row.pid)}
          />
          <ActivityStateBadge row={row} />
          {row.blockedByPid > 0 ? <WarningBadge>blocked</WarningBadge> : null}
          <Button
            aria-label="Refresh session"
            disabled={refreshing}
            onClick={onRefresh}
            presentation="muted"
            size="icon-xs"
            variant="ghost"
          >
            <RefreshCw
              aria-hidden="true"
              className={
                isSpinning
                  ? "size-3.5 animate-spin motion-reduce:animate-none"
                  : "size-3.5"
              }
            />
          </Button>
        </div>
        <SheetDescription className="wrap-break-word" presentation="identifier">
          {row.user} · {row.app} · {row.database} · {row.client}
        </SheetDescription>
      </SheetHeader>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        <section className="space-y-2">
          <InspectorSectionTitle>Timeline</InspectorSectionTitle>
          <SessionTimelineList row={row} />
        </section>
        <SessionWaitSection
          onSelectSession={onSelectSession}
          row={row}
          rows={rows}
        />
        <section className="space-y-2">
          <InspectorSectionTitle>Query</InspectorSectionTitle>
          <SqlCodeBlock sql={row.query} wrap={true} />
        </section>
      </div>
    </>
  );
}

export { SessionInspector };
