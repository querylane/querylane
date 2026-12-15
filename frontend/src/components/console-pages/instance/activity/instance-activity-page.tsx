import { cn } from "cn";
import { Activity, RefreshCw, TriangleExclamationPoint } from "lucide-react";
import { useState } from "react";
import { UnavailableNotice } from "@/components/access/permission-gate";
import { presentActivityStats } from "@/components/console-pages/instance/activity/activity-stats";
import {
  ActivityStateBadge,
  ActivityStatsBar,
  BlockingChainCard,
} from "@/components/console-pages/instance/activity/activity-summary";
import type { ActivitySessionRow } from "@/components/console-pages/instance/activity/activity-view-types";
import {
  EMPTY_FILTER_VALUE,
  getActivityBlockingChains,
  presentActivityFilterOptions,
  presentActivitySessionRows,
} from "@/components/console-pages/instance/activity/instance-activity-model";
import { ActivitySessionSheet } from "@/components/console-pages/instance/activity/session/sheet";
import { Pg19LockStatisticsCard } from "@/components/console-pages/instance/health/pg19-lock-statistics-card";
import { AsyncSectionState } from "@/components/section-feedback/async-section-state";
import { EmptyState } from "@/components/section-feedback/empty-state";
import { Button } from "@/components/ui/querylane/buttons/button";
import { WarningBadge } from "@/components/ui/querylane/feedback/warning-badge";
import { SqlCodeBlock } from "@/components/ui/querylane/syntax/sql-code-block";
import { DataTable } from "@/components/ui/tables/data-table/data-table";
import { DataTableFilterToolbar } from "@/components/ui/tables/data-table/filter-toolbar";
import type { DataTableFilterFacet } from "@/components/ui/tables/data-table/filter-types";
import type { DataTableColumnDef } from "@/components/ui/tables/data-table/model";
import { SortableHeader } from "@/components/ui/tables/data-table/sort-header";
import { usePermissions } from "@/hooks/api/console";
import { useMinimumSpin } from "@/hooks/use-minimum-spin";
import type { DbConnectionStatus } from "@/lib/resources/connection-status";
import type { UrlTableSearchRoute } from "@/lib/routes/search-state";
import { useUrlTableSearch } from "@/lib/routes/search-state";
import { handleAsyncAction } from "@/lib/ui-action";
import { isNonEmptyString } from "@/lib/value-guards";
import type { Status } from "@/protogen/google/rpc/status_pb";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import type {
  ConnectionActivityHealth,
  LockStatistics,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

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

const activityPartialErrorMessage = (partialErrors: Status[] | undefined) => {
  const firstMessage = partialErrors?.find((error) =>
    error.message.trim()
  )?.message;

  return firstMessage ?? "Activity data is unavailable for this instance.";
};

const ActivityUnavailable = ({
  connectionStatus,
  partialErrors,
}: {
  connectionStatus: DbConnectionStatus;
  partialErrors: Status[] | undefined;
}) => {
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
};

const ActivityPageHeader = ({
  lastRefreshedLabel,
  onRefresh,
  refreshing,
}: {
  lastRefreshedLabel: string | null;
  onRefresh: () => void;
  refreshing: boolean;
}) => {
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
};

const SessionsAccess = ({ children }: { children: React.ReactElement }) => {
  const reason = usePermissions().unavailableReason(
    Permission.ACTIVITY_SESSIONS_READ,
    "Viewing individual sessions"
  );

  if (reason === undefined) {
    return children;
  }

  return <UnavailableNotice reason={reason} title="Sessions" />;
};

const InstanceActivityPage = ({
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
}) => {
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

  const handleClearAll = () => {
    handleAsyncAction(async () => {
      await setSearch("");
    })();

    setStateFilter([]);

    setAppFilter([]);

    setDatabaseFilter([]);
  };

  const handleSelectSession = (row: ActivitySessionRow) => {
    setSelectedPid(row.pid);
  };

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
              onRowClick={handleSelectSession}
              tableKey="instance-activity-sessions"
              toolbarFilters={
                <DataTableFilterToolbar
                  dataSlot="activity-filter-bar"
                  facets={facets}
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
};

export { InstanceActivityPage };
