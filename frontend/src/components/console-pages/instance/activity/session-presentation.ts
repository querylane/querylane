import {
  formatActivityDuration,
  LONG_TRANSACTION_WARNING_SECONDS,
  safeCount,
} from "@/components/console-pages/instance/activity/activity-stats";

interface ActivitySessionLike {
  applicationName: string;
  backendAgeSeconds?: bigint | number | undefined;
  blockedByPid?: number | undefined;
  clientAddress?: string | undefined;
  clientPort?: number | undefined;
  databaseName: string;
  durationSeconds: bigint | number;
  pid: number;
  query: string;
  queryAgeSeconds?: bigint | number | undefined;
  state: string;
  transactionAgeSeconds?: bigint | number | undefined;
  username: string;
  waitEvent?: string | undefined;
  waitEventType?: string | undefined;
}

interface ActivitySessionRow {
  app: string;
  backendAgeSeconds: number | null;
  blockedByPid: number;
  client: string;
  database: string;
  duration: string;
  durationHot: boolean;
  durationSeconds: number;
  pid: number;
  query: string;
  queryAgeSeconds: number | null;
  state: string;
  stateTone: "default" | "success" | "warning";
  transactionAgeSeconds: number | null;
  user: string;
  wait: string;
  waitExplanation: string | null;
}

interface SessionTimelineItem {
  hot: boolean;
  label: string;
  muted: boolean;
  value: string;
}

const normalizeApplicationName = (name: string) => {
  const trimmed = name.trim();

  return trimmed.length > 0 ? trimmed : "(unnamed)";
};

const normalizeActivityValue = (value: string) => {
  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : "—";
};

const getSessionStateTone = (state: string) => {
  if (state === "active") {
    return "success";
  }

  if (state.startsWith("idle in transaction")) {
    return "warning";
  }

  return "default";
};

const WAIT_EVENT_TYPE_HINTS = new Map<string, string>([
  ["Activity", "Idle and waiting for work — the normal resting state."],
  ["BufferPin", "Waiting for exclusive access to a shared data buffer."],
  ["Client", "Waiting on the client to send or receive data over the network."],
  ["Extension", "Waiting inside an extension module."],
  ["IO", "Waiting for a disk read or write to finish."],
  ["IPC", "Waiting for another server process to respond."],
  [
    "Lock",
    "Waiting for a lock held by another session; it cannot proceed until that lock is released.",
  ],
  ["LWLock", "Waiting on a short internal memory lock, usually brief."],
  [
    "Timeout",
    "Sleeping in a timed wait, such as pg_sleep or a throttle delay.",
  ],
]);

const toOptionalSeconds = (value: bigint | number | undefined) => {
  if (value === undefined) {
    return null;
  }

  return Math.max(0, Math.floor(Number(value)));
};

const formatSessionClient = (session: ActivitySessionLike) => {
  const address = (session.clientAddress ?? "").trim();

  if (address.length === 0) {
    return "local socket";
  }

  const port = session.clientPort ?? 0;

  return port > 0 ? `${address}:${port}` : address;
};

const getSessionWait = (session: ActivitySessionLike) => {
  const waitEventType = normalizeActivityValue(session.waitEventType ?? "");
  const waitEvent = normalizeActivityValue(session.waitEvent ?? "");

  if (waitEventType === "—" && waitEvent === "—") {
    return "";
  }

  if (waitEventType === "—") {
    return waitEvent;
  }

  if (waitEvent === "—") {
    return waitEventType;
  }

  return `${waitEventType} · ${waitEvent}`;
};

const presentActivitySessionRow = (session: ActivitySessionLike) => {
  const durationSeconds = Math.max(
    0,
    Math.floor(Number(session.durationSeconds))
  );

  const state = normalizeActivityValue(session.state);
  const wait = getSessionWait(session);
  const waitEventType = (session.waitEventType ?? "").trim();

  return {
    app: normalizeApplicationName(session.applicationName),
    backendAgeSeconds: toOptionalSeconds(session.backendAgeSeconds),
    blockedByPid: safeCount(session.blockedByPid),
    client: formatSessionClient(session),
    database: normalizeActivityValue(session.databaseName),
    duration: formatActivityDuration(durationSeconds),
    durationHot:
      durationSeconds >= LONG_TRANSACTION_WARNING_SECONDS ||
      state.startsWith("idle in transaction") ||
      Boolean(session.blockedByPid),
    durationSeconds,
    pid: safeCount(session.pid),
    query: normalizeActivityValue(session.query),
    queryAgeSeconds: toOptionalSeconds(session.queryAgeSeconds),
    state,
    stateTone: getSessionStateTone(state),
    transactionAgeSeconds: toOptionalSeconds(session.transactionAgeSeconds),
    user: normalizeActivityValue(session.username),
    wait,
    waitExplanation:
      wait.length > 0
        ? (WAIT_EVENT_TYPE_HINTS.get(waitEventType) ?? null)
        : null,
  } satisfies ActivitySessionRow;
};

const presentSessionTimeline = (row: ActivitySessionRow) => {
  const transactionHot =
    row.transactionAgeSeconds !== null &&
    row.transactionAgeSeconds >= LONG_TRANSACTION_WARNING_SECONDS;

  const queryHot =
    row.state === "active" &&
    row.queryAgeSeconds !== null &&
    row.queryAgeSeconds >= LONG_TRANSACTION_WARNING_SECONDS;

  let queryValue = "none yet";

  if (row.queryAgeSeconds !== null) {
    queryValue =
      row.state === "active"
        ? `running for ${formatActivityDuration(row.queryAgeSeconds)}`
        : `last started ${formatActivityDuration(row.queryAgeSeconds)} ago`;
  }

  return [
    {
      hot: false,
      label: "Connected",
      muted: row.backendAgeSeconds === null,
      value:
        row.backendAgeSeconds === null
          ? "—"
          : `${formatActivityDuration(row.backendAgeSeconds)} ago`,
    },
    {
      hot: transactionHot,
      label: "Transaction",
      muted: row.transactionAgeSeconds === null,
      value:
        row.transactionAgeSeconds === null
          ? "none open"
          : `open for ${formatActivityDuration(row.transactionAgeSeconds)}`,
    },
    {
      hot: queryHot,
      label: row.state === "active" ? "Query" : "Last query",
      muted: row.queryAgeSeconds === null,
      value: queryValue,
    },
  ] satisfies SessionTimelineItem[];
};

export type { ActivitySessionLike, ActivitySessionRow, SessionTimelineItem };

export { presentActivitySessionRow, presentSessionTimeline };
