import type { ActivityLike } from "@/components/console-pages/instance/activity/activity-stats";
import type { ActivitySessionRow } from "@/components/console-pages/instance/activity/session-presentation";
import { presentActivitySessionRow } from "@/components/console-pages/instance/activity/session-presentation";

interface ActivitySessionFilters {
  app: string | null;
  database: string | null;
  search: string;
  state: string | null;
}

const EMPTY_FILTER_VALUE = null satisfies null;

const matchesFilter = (value: string, filterValue: string | null) =>
  filterValue === EMPTY_FILTER_VALUE || value === filterValue;

const presentActivitySessionRows = (
  activity: ActivityLike | undefined,
  filters: ActivitySessionFilters
) => {
  const normalizedSearch = filters.search.trim().toLowerCase();
  const rows: ActivitySessionRow[] = [];
  const sessions = activity?.sessions ?? [];

  for (const rawSession of sessions) {
    const session = presentActivitySessionRow(rawSession);

    const matchesSearch =
      normalizedSearch.length === 0 ||
      [
        String(session.pid),
        session.user,
        session.app,
        session.database,
        session.state,
        session.query,
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalizedSearch);

    if (
      matchesFilter(session.state, filters.state) &&
      matchesFilter(session.app, filters.app) &&
      matchesFilter(session.database, filters.database) &&
      matchesSearch
    ) {
      rows.push(session);
    }
  }

  return rows;
};

const uniqueSorted = (values: Iterable<string>) =>
  [...new Set(values)].toSorted((left, right) => left.localeCompare(right));

const presentActivityFilterOptions = (
  rows: readonly ActivitySessionRow[],
  key: "app" | "database" | "state"
) => uniqueSorted(rows.map((row) => row[key]));

const getActivityBlockingChains = (rows: readonly ActivitySessionRow[]) => {
  const blocked = rows.filter((row) => row.blockedByPid > 0);
  const blockerPids = [...new Set(blocked.map((row) => row.blockedByPid))];

  return blockerPids.map((blockerPid) => ({
    blocked: blocked.filter((row) => row.blockedByPid === blockerPid),
    blocker: rows.find((row) => row.pid === blockerPid) ?? null,
    blockerPid,
  }));
};

export {
  EMPTY_FILTER_VALUE,
  getActivityBlockingChains,
  presentActivityFilterOptions,
  presentActivitySessionRows,
};
