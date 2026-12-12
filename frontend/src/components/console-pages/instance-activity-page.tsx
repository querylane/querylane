import {
  Activity,
  LockKeyhole,
  RefreshCw,
  TriangleExclamationPoint,
} from "lucide-react";
import { useState } from "react";
import { AsyncSectionState } from "@/components/async-section-state";
import {
  InstanceStatItem,
  InstanceStatsBar,
} from "@/components/console-pages/console-layout";
import {
  EMPTY_FILTER_VALUE,
  getActivityBlockingChains,
  presentActivityFilterOptions,
  presentActivitySessionRows,
  presentActivityStats,
  presentSessionTimeline,
} from "@/components/console-pages/instance-activity-model";
import { Pg19LockStatisticsCard } from "@/components/console-pages/pg19-lock-statistics-card";
import { EmptyState } from "@/components/empty-state";
import { UnavailableNotice } from "@/components/permission-gate";
import { Badge } from "@/components/querylane-ui/badge";
import { Button } from "@/components/querylane-ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/querylane-ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/querylane-ui/sheet";
import { SqlCodeBlock } from "@/components/querylane-ui/sql-code-block";
import { WarningBadge } from "@/components/querylane-ui/warning-badge";
import { CopyIconButton } from "@/components/ui/copy-icon-button";
import { DataTable, SortableHeader } from "@/components/ui/data-table";
import { DataTableFilterToolbar } from "@/components/ui/data-table-filter-toolbar";
import type { DataTableFilterFacet } from "@/components/ui/data-table-filter-toolbar-types";
import type { DataTableColumnDef } from "@/components/ui/data-table-model";
import { usePermissions } from "@/hooks/api/console";
import { useMinimumSpin } from "@/hooks/use-minimum-spin";
import type { DbConnectionStatus } from "@/lib/console-resources";
import { handleAsyncAction } from "@/lib/ui-action";
import {
  type UrlTableSearchRoute,
  useUrlTableSearch,
} from "@/lib/url-search-state";
import { cn } from "@/lib/utils";
import { isNonEmptyString } from "@/lib/value-guards";
import type { Status } from "@/protogen/google/rpc/status_pb";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import type {
  ConnectionActivityHealth,
  LockStatistics,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

type ActivityStat = ReturnType<typeof presentActivityStats>[number];
type ActivitySessionRow = ReturnType<typeof presentActivitySessionRows>[number];
type BlockingChain = ReturnType<typeof getActivityBlockingChains>[number];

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

const ACTIVITY_COLUMNS: DataTableColumnDef<ActivitySessionRow>[] = [
  {
    accessorFn: (row) => row.pid,
    cell: ({ row }) => (
      <span className="font-mono text-xs tabular-nums">{row.original.pid}</span>
    ),
    header: ({ column }) => (
      <SortableHeader column={column}>PID</SortableHeader>
    ),
    id: "pid",
    sortFn: "basic",
  },
  {
    accessorFn: (row) => `${row.user} ${row.app}`,
    cell: ({ row }) => (
      <div className="min-w-0">
        <div className="truncate font-mono text-sm">{row.original.user}</div>
        <div className="truncate text-xs text-muted-foreground">
          {row.original.app}
        </div>
      </div>
    ),
    header: ({ column }) => (
      <SortableHeader column={column}>User · app</SortableHeader>
    ),
    id: "user",
  },
  {
    accessorFn: (row) => row.database,
    cell: ({ row }) => row.original.database,
    header: ({ column }) => <SortableHeader column={column}>DB</SortableHeader>,
    id: "database",
    meta: { cellClassName: "font-mono text-sm text-muted-foreground" },
  },
  {
    accessorFn: (row) => row.state,
    cell: ({ row }) => (
      <div className="flex flex-wrap items-center gap-1.5">
        <ActivityStateBadge row={row.original} />
        {row.original.blockedByPid > 0 ? (
          <WarningBadge>blocked</WarningBadge>
        ) : null}
      </div>
    ),
    header: ({ column }) => (
      <SortableHeader column={column}>State</SortableHeader>
    ),
    id: "state",
  },
  {
    accessorFn: (row) => row.durationSeconds,
    cell: ({ row }) => (
      <span
        className={cn(
          "font-mono text-sm tabular-nums",
          row.original.durationHot
            ? "text-warning-700 dark:text-warning-300"
            : "text-muted-foreground"
        )}
      >
        {row.original.duration}
      </span>
    ),
    header: ({ column }) => (
      <SortableHeader column={column}>Duration</SortableHeader>
    ),
    id: "duration",
    sortFn: "basic",
  },
  {
    accessorFn: (row) => row.query,
    cell: ({ row }) => (
      <div className="max-w-[420px] min-w-0 overflow-hidden">
        <SqlCodeBlock
          copyable={false}
          presentation="compact"
          sql={row.original.query}
          variant="inline"
        />
      </div>
    ),
    enableSorting: false,
    header: () => "Query",
    id: "query",
  },
];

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

function SessionEndedContent({ pid }: { pid: number }) {
  return (
    <>
      <SheetHeader presentation="inspector">
        <SheetTitle presentation="query">Session {pid}</SheetTitle>
        <SheetDescription>
          This session is no longer visible in pg_stat_activity.
        </SheetDescription>
      </SheetHeader>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        <EmptyState
          description="It finished or was disconnected while this panel was open."
          icon={Activity}
          title="Session ended"
        />
      </div>
    </>
  );
}

function SessionSheetContent({
  onRefresh,
  onSelectSession,
  pid,
  refreshing,
  row,
  rows,
}: {
  onRefresh: () => void;
  onSelectSession: (pid: number) => void;
  pid: number | null;
  refreshing: boolean;
  row: ActivitySessionRow | null;
  rows: ActivitySessionRow[];
}) {
  if (pid === null) {
    return null;
  }
  if (!row) {
    return <SessionEndedContent pid={pid} />;
  }
  return (
    <SessionInspector
      onRefresh={onRefresh}
      onSelectSession={onSelectSession}
      refreshing={refreshing}
      row={row}
      rows={rows}
    />
  );
}

function activityPartialErrorMessage(partialErrors: Status[] | undefined) {
  const firstMessage = partialErrors?.find((error) =>
    error.message.trim()
  )?.message;
  return firstMessage ?? "Activity data is unavailable for this instance.";
}

function ActivityUnavailable({
  connectionStatus,
  partialErrors,
}: {
  connectionStatus: DbConnectionStatus;
  partialErrors: Status[] | undefined;
}) {
  if (connectionStatus !== "connected") {
    return (
      <EmptyState
        description="Connect the instance before Querylane can read pg_stat_activity."
        icon={Activity}
        title="Activity unavailable"
      />
    );
  }

  return (
    <EmptyState
      description={activityPartialErrorMessage(partialErrors)}
      icon={TriangleExclamationPoint}
      title="Activity data unavailable"
    />
  );
}

function ActivitySessionSheet({
  onRefresh,
  onSelectSession,
  refreshing,
  selectedPid,
  selectedSession,
  rows,
}: {
  onRefresh: () => void;
  onSelectSession: (pid: number | null) => void;
  refreshing: boolean;
  selectedPid: number | null;
  selectedSession: ActivitySessionRow | null;
  rows: ActivitySessionRow[];
}) {
  return (
    <Sheet
      onOpenChange={(open) => {
        if (!open) {
          onSelectSession(null);
        }
      }}
      open={selectedPid !== null}
    >
      <SheetContent
        className="overflow-hidden"
        presentation="detail"
        side="right"
        // Registry sheets cap at sm:max-w-sm; the session inspector needs a
        // wide drawer, so use the app-owned detail-width variant.
        width="detail"
      >
        <SessionSheetContent
          onRefresh={onRefresh}
          onSelectSession={onSelectSession}
          pid={selectedPid}
          refreshing={refreshing}
          row={selectedSession}
          rows={rows}
        />
      </SheetContent>
    </Sheet>
  );
}

function ActivityPageHeader({
  lastRefreshedLabel,
  onRefresh,
  refreshing,
}: {
  lastRefreshedLabel: string | null;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const isSpinning = useMinimumSpin(refreshing);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold tracking-tight">Activity</h2>
        <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
          {isNonEmptyString(lastRefreshedLabel) ? (
            <span className="hidden sm:inline">{lastRefreshedLabel}</span>
          ) : null}
          <Button
            aria-label="Refresh activity"
            disabled={refreshing}
            onClick={onRefresh}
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
      </div>
      <p className="max-w-3xl text-sm text-muted-foreground">
        Shows who is connected to this server right now, what they are running,
        and whether anything is stuck waiting on a lock. It lists up to 50
        sessions, riskiest first: refresh to take a new snapshot.
      </p>
    </div>
  );
}

/**
 * Without session access the server omits individual sessions: explain that
 * instead of rendering an empty sessions table.
 */
function SessionsAccess({ children }: { children: React.ReactNode }) {
  const reason = usePermissions().unavailableReason(
    Permission.ACTIVITY_SESSIONS_READ,
    "Viewing individual sessions"
  );
  if (reason === undefined) {
    return children;
  }
  return <UnavailableNotice reason={reason} title="Sessions" />;
}

function InstanceActivityPage({
  activity,
  lockStatistics,
  connectionStatus,
  lastRefreshedLabel,
  onRefresh,
  partialErrors,
  pending,
  refreshing,
  searchRoute,
}: {
  activity: ConnectionActivityHealth | undefined;
  lockStatistics?: LockStatistics | undefined;
  connectionStatus: DbConnectionStatus;
  lastRefreshedLabel: string | null;
  onRefresh: () => void;
  partialErrors: Status[] | undefined;
  pending: boolean;
  refreshing: boolean;
  searchRoute: UrlTableSearchRoute;
}) {
  const [search, setSearch] = useUrlTableSearch(searchRoute);
  const [stateFilter, setStateFilter] = useState<string[]>([]);
  const [appFilter, setAppFilter] = useState<string[]>([]);
  const [databaseFilter, setDatabaseFilter] = useState<string[]>([]);
  const [selectedPid, setSelectedPid] = useState<number | null>(null);

  const stats = presentActivityStats(
    connectionStatus === "connected" ? activity : undefined
  );
  const allRows = presentActivitySessionRows(activity, {
    app: EMPTY_FILTER_VALUE,
    database: EMPTY_FILTER_VALUE,
    search: "",
    state: EMPTY_FILTER_VALUE,
  });
  const rows = presentActivitySessionRows(activity, {
    app: appFilter[0] ?? EMPTY_FILTER_VALUE,
    database: databaseFilter[0] ?? EMPTY_FILTER_VALUE,
    search,
    state: stateFilter[0] ?? EMPTY_FILTER_VALUE,
  });
  const blockingChains = getActivityBlockingChains(allRows);
  const hasActivity = connectionStatus === "connected" && Boolean(activity);
  // Resolve the open drawer's session from the freshest snapshot instead of
  // capturing the row at click time, so a refresh updates the drawer in place
  // and a vanished session gets an explicit "ended" state.
  const selectedSession =
    selectedPid === null
      ? null
      : (allRows.find((row) => row.pid === selectedPid) ?? null);

  const facets = [
    {
      label: "State",
      onChange: setStateFilter,
      options: presentActivityFilterOptions(allRows, "state").map((value) => ({
        label: value,
        value,
      })),
      selected: stateFilter,
      singleSelect: true,
    },
    {
      label: "App",
      onChange: setAppFilter,
      options: presentActivityFilterOptions(allRows, "app").map((value) => ({
        label: value,
        value,
      })),
      selected: appFilter,
      singleSelect: true,
    },
    {
      label: "DB",
      onChange: setDatabaseFilter,
      options: presentActivityFilterOptions(allRows, "database").map(
        (value) => ({ label: value, value })
      ),
      selected: databaseFilter,
      singleSelect: true,
    },
  ] satisfies DataTableFilterFacet[];

  function handleClearAll() {
    handleAsyncAction(() => setSearch(""))();
    setStateFilter([]);
    setAppFilter([]);
    setDatabaseFilter([]);
  }

  return (
    <section
      aria-busy={refreshing}
      aria-label="Activity"
      className="flex flex-col gap-6"
    >
      <ActivityPageHeader
        lastRefreshedLabel={lastRefreshedLabel}
        onRefresh={onRefresh}
        refreshing={refreshing}
      />

      <ActivityStatsBar
        activity={activity}
        hasActivity={hasActivity}
        stats={stats}
      />

      <SessionsAccess>
        <AsyncSectionState
          emptyState={
            <ActivityUnavailable
              connectionStatus={connectionStatus}
              partialErrors={partialErrors}
            />
          }
          hasContent={hasActivity}
          isPending={connectionStatus === "connected" && pending}
          loadingMessage="Loading activity…"
        >
          {blockingChains.length > 0 ? (
            <BlockingChainCard chains={blockingChains} />
          ) : null}

          <section className="flex flex-col gap-3">
            <DataTable
              columns={ACTIVITY_COLUMNS}
              data={rows}
              emptyResourceName="sessions"
              initialSorting={[{ desc: true, id: "duration" }]}
              onRowClick={(row) => {
                setSelectedPid(row.pid);
              }}
              tableKey="instance-activity-sessions"
              toolbarFilters={
                <DataTableFilterToolbar
                  dataSlot="activity-filter-bar"
                  facets={facets}
                  hideSearchFromAgent={true}
                  onClearAll={handleClearAll}
                  onSearchChange={handleAsyncAction(setSearch)}
                  searchPlaceholder="Search query, user, app…"
                  searchValue={search}
                />
              }
            />
          </section>
        </AsyncSectionState>
      </SessionsAccess>

      {connectionStatus === "connected" ? (
        <Pg19LockStatisticsCard statistics={lockStatistics} />
      ) : null}

      <ActivitySessionSheet
        onRefresh={onRefresh}
        onSelectSession={setSelectedPid}
        refreshing={refreshing}
        rows={allRows}
        selectedPid={selectedPid}
        selectedSession={selectedSession}
      />
    </section>
  );
}

export { InstanceActivityPage };
