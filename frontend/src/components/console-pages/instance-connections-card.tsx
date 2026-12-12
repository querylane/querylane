import { Link } from "@tanstack/react-router";
import { Lock, Timer, Users } from "lucide-react";
import {
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
  OverviewFooterLinkContent,
  StatusChip,
} from "@/components/console-pages/overview-kit";
import {
  OVERVIEW_FOOTER_LINK_CLASS,
  type StatusTone,
} from "@/components/console-pages/overview-kit-classes";
import { EmptyState } from "@/components/empty-state";
import { ListCells } from "@/components/list-view/list-cells";
import { ListSortHeader } from "@/components/list-view/list-sort-header";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/querylane-ui/table";
import {
  type ListColumnOption,
  useListColumnSelection,
  useListSorting,
} from "@/lib/list-columns";
import {
  type ListSort,
  listSortDirection,
  sortListRows,
} from "@/lib/list-layout";
import { formatElapsedDuration } from "@/lib/metrics";
import { cn } from "@/lib/utils";
import type {
  ApplicationConnections,
  ConnectionActivityHealth,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

interface InstanceConnectionsCardProps {
  activity: ConnectionActivityHealth | undefined;
  className?: string;
  instanceId: string;
  isPending: boolean;
}

/**
 * The disjoint pg_stat_activity states the ledger has a column for. Lock
 * waiters are NOT a state — they are a subset of active backends — so they
 * surface as a signal row instead of a column.
 */
const CONNECTION_STATES = [
  {
    className: "bg-chart-1",
    key: "activeConnections",
    label: "Active",
    short: "Active",
  },
  {
    className: "bg-muted-foreground/45",
    key: "idleConnections",
    label: "Idle",
    short: "Idle",
  },
  {
    className: "bg-chart-4",
    key: "idleInTransactionConnections",
    label: "Idle in transaction",
    short: "Idle in txn",
  },
] as const;

const PERCENT = 100;
const MS_PER_SECOND = 1000;
/** Rows beyond this fold into a "more on the Activity page" line. */
const MAX_APPLICATION_ROWS = 10;
/** Sentinel the backend emits for backends that set no application_name. */
const UNNAMED_APPLICATION = "(unnamed)";
const LEDGER_COLUMNS = [
  { id: "application", label: "Application", required: true },
  ...CONNECTION_STATES.map((state) => ({ id: state.key, label: state.label })),
  { id: "total", label: "Total" },
] satisfies ListColumnOption[];

function widthPercent(count: number, denominator: number): string {
  return denominator <= 0 ? "0%" : `${(count / denominator) * PERCENT}%`;
}

function Swatch({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-2 shrink-0 rounded-control-xs",
        className
      )}
    />
  );
}

/**
 * The live total against max_connections, with the bar split by state so
 * the composition reads at a glance before the per-application ledger.
 */
// Mirrors the backend's connection health grading (server_info.go).
const CAPACITY_WARNING_RATIO = 0.8;
const CAPACITY_CRITICAL_RATIO = 0.9;

function capacityTone(ratio: number): StatusTone {
  if (ratio >= CAPACITY_CRITICAL_RATIO) {
    return "error";
  }
  return ratio >= CAPACITY_WARNING_RATIO ? "warning" : "muted";
}

/**
 * Headroom first: what people check here is how close the instance is to
 * max_connections, so the limit sits in the headline, the bar spans the full
 * limit, and the free slots are spelled out.
 */
function CapacityLine({ activity }: { activity: ConnectionActivityHealth }) {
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
      <div
        aria-label={label}
        className="flex h-2 gap-px overflow-hidden rounded-full bg-muted"
        role="img"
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
}

interface ActivitySignal {
  icon: typeof Lock;
  key: string;
  text: string;
  toneClassName: string;
}

function collectSignals(activity: ConnectionActivityHealth): ActivitySignal[] {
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
}

/**
 * Lock waits and long-running transactions overlap the state counts, so they
 * render as tinted rows — loud when present, absent when healthy.
 */
function ActivitySignals({ activity }: { activity: ConnectionActivityHealth }) {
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
}

/** Names the swatch-only column headers below. */
function StateLegend({ visible }: { visible: ReadonlySet<string> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {CONNECTION_STATES.filter((state) => visible.has(state.key)).map(
        (state) => (
          <span className="flex items-center gap-1.5" key={state.key}>
            <Swatch className={state.className} />
            {state.short}
          </span>
        )
      )}
    </div>
  );
}

function ApplicationLabel({ name }: { name: string }) {
  if (name === UNNAMED_APPLICATION) {
    return (
      <span
        className="block truncate text-muted-foreground italic"
        title="Clients that don't set application_name"
      >
        no name set
      </span>
    );
  }

  return (
    <span className="block truncate font-mono" title={name}>
      {name}
    </span>
  );
}

function Count({ bold = false, value }: { bold?: boolean; value: number }) {
  return (
    <span
      className={cn(
        "tabular-nums",
        bold && "font-medium",
        value === 0 && "text-muted-foreground/50"
      )}
    >
      {value}
    </span>
  );
}

/**
 * Swatch-only state headers: at the card's fixed column width, text headers
 * left no room for application names.
 */
function LedgerHeader({
  order,
  sortState,
}: {
  order: readonly string[];
  sortState: { sorting: ListSort[]; setSorting: (next: ListSort[]) => void };
}) {
  return (
    <TableHeader>
      <TableRow presentation="static">
        {order.map((id) => {
          const state = CONNECTION_STATES.find(
            (candidate) => candidate.key === id
          );
          const label =
            LEDGER_COLUMNS.find((column) => column.id === id)?.label ?? id;
          return (
            <TableHead
              aria-label={label}
              aria-sort={listSortDirection(id, sortState.sorting)}
              className="h-7"
              key={id}
              presentation={
                id === "application" ? "connection-leading" : "connection"
              }
            >
              <ListSortHeader id={id} label={label} {...sortState}>
                {state ? <Swatch className={state.className} /> : label}
              </ListSortHeader>
            </TableHead>
          );
        })}
      </TableRow>
    </TableHeader>
  );
}

function LedgerRow({
  app,
  order,
}: {
  app: ApplicationConnections;
  order: readonly string[];
}) {
  return (
    <TableRow>
      <ListCells
        cells={{
          application: (
            <TableCell
              className="w-full max-w-0"
              presentation="connection-name"
            >
              <ApplicationLabel name={app.applicationName} />
            </TableCell>
          ),
          ...Object.fromEntries(
            CONNECTION_STATES.map((state) => [
              state.key,
              <TableCell
                className="w-9 text-right"
                key={state.key}
                presentation="connection-value"
              >
                <Count value={app[state.key]} />
              </TableCell>,
            ])
          ),
          total: (
            <TableCell
              className="w-9 text-right"
              presentation="connection-total"
            >
              <Count bold={true} value={app.totalConnections} />
            </TableCell>
          ),
        }}
        order={order}
      />
    </TableRow>
  );
}

function LedgerFooter({
  activity,
  order,
}: {
  activity: ConnectionActivityHealth;
  order: readonly string[];
}) {
  return (
    <TableFooter presentation="transparent">
      <TableRow presentation="static">
        <ListCells
          cells={{
            application: (
              <TableCell presentation="connection-name">Total</TableCell>
            ),
            ...Object.fromEntries(
              CONNECTION_STATES.map((state) => [
                state.key,
                <TableCell
                  className="w-9 text-right"
                  key={state.key}
                  presentation="connection-value-summary"
                >
                  <Count bold={true} value={activity[state.key]} />
                </TableCell>,
              ])
            ),
            total: (
              <TableCell
                className="w-9 text-right"
                presentation="connection-total-summary"
              >
                <Count bold={true} value={activity.totalConnections} />
              </TableCell>
            ),
          }}
          order={order}
        />
      </TableRow>
    </TableFooter>
  );
}

function ApplicationBreakdown({
  activity,
}: {
  activity: ConnectionActivityHealth;
}) {
  const columnSelection = useListColumnSelection(
    "instance-applications",
    LEDGER_COLUMNS
  );
  const visible = new Set(columnSelection.visibleIds);
  const sortState = useListSorting(
    "instance-applications",
    LEDGER_COLUMNS.map((column) => column.id)
  );
  const shown = sortListRows(activity.byApplication, sortState.sorting, {
    application: (row) => row.applicationName,
    total: (row) => row.totalConnections,
    ...Object.fromEntries(
      CONNECTION_STATES.map((state) => [
        state.key,
        (row: ApplicationConnections) => row[state.key],
      ])
    ),
  }).slice(0, MAX_APPLICATION_ROWS);

  return (
    <>
      <StateLegend visible={visible} />
      <Table presentation="compact">
        <LedgerHeader
          order={columnSelection.visibleIds}
          sortState={sortState}
        />
        <TableBody>
          {shown.length === 0 ? (
            <TableRow presentation="static">
              <TableCell
                className="text-center"
                colSpan={columnSelection.visibleIds.length}
                presentation="empty"
              >
                No client connections right now.
              </TableCell>
            </TableRow>
          ) : (
            shown.map((app) => (
              <LedgerRow
                app={app}
                key={app.applicationName}
                order={columnSelection.visibleIds}
              />
            ))
          )}
        </TableBody>
        {/* With one application the total row would repeat it exactly. */}
        {shown.length > 1 ? (
          <LedgerFooter
            activity={activity}
            order={columnSelection.visibleIds}
          />
        ) : null}
      </Table>
    </>
  );
}

/**
 * The card's one call to action, pinned to its bottom edge as a footer so it
 * reads as "where this leads" rather than a stray control in the title row.
 * Applications cut from the ledger are mentioned here, where the reader can
 * act on them. The focus ring is inset because the link bleeds to the card
 * edge and the card clips overflow.
 */
function SessionsFooterLink({
  activity,
  instanceId,
}: {
  activity: ConnectionActivityHealth | undefined;
  instanceId: string;
}) {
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
}

function ConnectionsCardBody({
  activity,
  isPending,
}: {
  activity: ConnectionActivityHealth | undefined;
  isPending: boolean;
}) {
  if (isPending && !activity) {
    return (
      <div className="h-full min-h-40 animate-pulse rounded-lg bg-muted/40 motion-reduce:animate-none" />
    );
  }

  // The card only renders for connected instances, so a missing payload means
  // the health check failed or pg_stat_activity was unreadable — never that
  // the instance is disconnected.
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
}

/**
 * Live connection composition from a pg_stat_activity snapshot
 * (CheckInstanceHealth), laid out as a ledger: a one-line capacity meter,
 * overlapping signals (lock waits, long transactions) as tinted rows, then a
 * table with one row per application and one column per state. Numbers over
 * bars, because the card has to read the same with two applications and with
 * thirty. The footer link routes to the Activity page, where sessions are
 * listed live.
 */
export function InstanceConnectionsCard({
  activity,
  className,
  instanceId,
  isPending,
}: InstanceConnectionsCardProps) {
  return (
    <OverviewCard className={className}>
      <OverviewCardHeader icon={Users} title="Connections" />
      <OverviewCardBody className="flex flex-col gap-4">
        <ConnectionsCardBody activity={activity} isPending={isPending} />
      </OverviewCardBody>
      <SessionsFooterLink activity={activity} instanceId={instanceId} />
    </OverviewCard>
  );
}
