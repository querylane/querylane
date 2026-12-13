import type { ActivitySessionLike } from "@/components/console-pages/instance/activity/session-presentation";

interface ActivityLike {
  activeConnections?: number | undefined;
  idleConnections?: number | undefined;
  idleInTransactionConnections?: number | undefined;
  longestTransactionSeconds?: bigint | number | undefined;
  sessions?: readonly ActivitySessionLike[] | undefined;
  waitingForLockConnections?: number | undefined;
}

interface ActivityStat {
  hint: string;
  label: string;
  tone: "default" | "danger" | "warning";
  value: string;
}

const ACTIVE_HINT = "Sessions running a query right now.";

const IDLE_HINT =
  "Connected but sitting idle, waiting for the client to send its next command.";

const IDLE_IN_TRANSACTION_HINT =
  "Inside an open transaction but not running a query. These hold locks and can block other sessions.";

const WAITING_HINT = "Blocked, waiting on a lock that another session holds.";

const OLDEST_TRANSACTION_HINT =
  "How long the oldest transaction has been open. Long ones bloat tables and keep locks held.";

const SECONDS_PER_MINUTE = 60;

const SECONDS_PER_HOUR = 3600;

const LONG_TRANSACTION_WARNING_SECONDS = 300;

function safeCount(value: number | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : 0;
}

function formatCount(value: number | undefined) {
  return safeCount(value).toLocaleString();
}

function formatActivityDuration(value: bigint | number | undefined) {
  const totalSeconds = Math.max(0, Math.floor(Number(value ?? 0)));

  if (totalSeconds < SECONDS_PER_MINUTE) {
    return `${totalSeconds}s`;
  }

  const hours = Math.floor(totalSeconds / SECONDS_PER_HOUR);

  const minutes = Math.floor(
    (totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE
  );

  const seconds = totalSeconds % SECONDS_PER_MINUTE;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  if (seconds === 0) {
    return `${minutes}m`;
  }

  return `${minutes}m ${seconds}s`;
}

function presentActivityStats(activity: ActivityLike | undefined) {
  if (!activity) {
    return [
      { hint: ACTIVE_HINT, label: "Active", tone: "default", value: "—" },
      { hint: IDLE_HINT, label: "Idle", tone: "default", value: "—" },
      {
        hint: IDLE_IN_TRANSACTION_HINT,
        label: "Idle in transaction",
        tone: "default",
        value: "—",
      },
      { hint: WAITING_HINT, label: "Waiting", tone: "default", value: "—" },
      {
        hint: OLDEST_TRANSACTION_HINT,
        label: "Oldest transaction",
        tone: "default",
        value: "—",
      },
    ] satisfies ActivityStat[];
  }

  const idleInTransaction = safeCount(activity?.idleInTransactionConnections);
  const waiting = safeCount(activity?.waitingForLockConnections);

  return [
    {
      hint: ACTIVE_HINT,
      label: "Active",
      tone: "default",
      value: formatCount(activity?.activeConnections),
    },
    {
      hint: IDLE_HINT,
      label: "Idle",
      tone: "default",
      value: formatCount(activity?.idleConnections),
    },
    {
      hint: IDLE_IN_TRANSACTION_HINT,
      label: "Idle in transaction",
      tone: idleInTransaction > 0 ? "warning" : "default",
      value: formatCount(idleInTransaction),
    },
    {
      hint: WAITING_HINT,
      label: "Waiting",
      tone: waiting > 0 ? "danger" : "default",
      value: formatCount(waiting),
    },
    {
      hint: OLDEST_TRANSACTION_HINT,
      label: "Oldest transaction",
      tone:
        Number(activity?.longestTransactionSeconds ?? 0) >=
        LONG_TRANSACTION_WARNING_SECONDS
          ? "warning"
          : "default",
      value: formatActivityDuration(activity?.longestTransactionSeconds),
    },
  ] satisfies ActivityStat[];
}

export type { ActivityLike, ActivityStat };

export {
  formatActivityDuration,
  LONG_TRANSACTION_WARNING_SECONDS,
  presentActivityStats,
  safeCount,
};
