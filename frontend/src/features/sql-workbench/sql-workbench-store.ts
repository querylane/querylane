import { toast } from "@ui-sdk/react/toast";
import { en } from "zod/locales";
import { type ZodMiniType, z } from "zod/mini";
import { create } from "zustand";
import {
  type PersistStorage,
  persist,
  type StorageValue,
} from "zustand/middleware";
import { captureException } from "@/lib/diagnostics";
import { isNonEmptyString } from "@/lib/value-guards";

z.config(en());

/**
 * Editor tabs, run history and saved queries for the SQL workbench.
 *
 * Everything here is scoped to one database (`instanceId/databaseId`) so
 * switching databases never shows another database's drafts. State lives in
 * localStorage for now: the roadmap's saved-query library moves it server-side
 * once Querylane has user identity.
 */

type HistoryStatus = "ok" | "error" | "cancelled";

interface SqlTab {
  createdAt: number;
  /**
   * Schema unqualified names resolve against, sent with every statement as
   * the transaction's search_path. Unset means the role's own search_path.
   */
  defaultSchema?: string | undefined;
  id: string;
  /** Saved query this tab was opened from, if any. */
  savedQueryId?: string | undefined;
  text: string;
  title: string;
}

interface SqlHistoryEntry {
  durationMs: number;
  errorSummary?: string | undefined;
  id: string;
  rowCount?: number | undefined;
  startedAt: number;
  statement: string;
  status: HistoryStatus;
}

interface SavedQuery {
  createdAt: number;
  id: string;
  name: string;
  statement: string;
  updatedAt: number;
}

interface SqlWorkspace {
  activeTabId: string;
  nextTabNumber: number;
  tabs: SqlTab[];
}

interface SqlWorkbenchState {
  addTab: (
    scope: string,
    tab?: Partial<Pick<SqlTab, "text" | "title">>
  ) => string;
  clearHistory: (scope: string) => void;
  closeTab: (scope: string, tabId: string) => void;
  deleteSavedQuery: (scope: string, id: string) => void;
  ensureWorkspace: (scope: string) => void;
  history: Record<string, SqlHistoryEntry[]>;
  openSavedQuery: (scope: string, id: string) => string | undefined;
  recordHistory: (scope: string, entry: Omit<SqlHistoryEntry, "id">) => void;
  savedQueries: Record<string, SavedQuery[]>;
  saveQuery: (
    scope: string,
    input: { name: string; statement: string; tabId?: string | undefined }
  ) => string;
  setActiveTab: (scope: string, tabId: string) => void;
  updateTabSchema: (
    scope: string,
    tabId: string,
    defaultSchema: string | undefined
  ) => void;
  updateTabText: (scope: string, tabId: string, text: string) => void;
  workspaces: Record<string, SqlWorkspace>;
}

type PersistedSqlWorkbench = Pick<
  SqlWorkbenchState,
  "history" | "savedQueries" | "workspaces"
>;

const sqlTabSchema = z.object({
  createdAt: z.number(),
  defaultSchema: z.optional(z.string()),
  id: z.string().check(z.minLength(1)),
  savedQueryId: z.optional(z.string()),
  text: z.string(),
  title: z.string(),
});
const sqlWorkspaceSchema = z
  .object({
    activeTabId: z.string().check(z.minLength(1)),
    nextTabNumber: z.int().check(z.gt(0)),
    tabs: z.array(sqlTabSchema).check(z.minLength(1)),
  })
  .check(
    z.refine(
      (workspace) =>
        workspace.tabs.some((tab) => tab.id === workspace.activeTabId),
      {
        error: "The active SQL tab is missing",
      }
    )
  );
const persistedWorkbenchSchema: ZodMiniType<PersistedSqlWorkbench> = z.object({
  history: z.record(
    z.string(),
    z.array(
      z.object({
        durationMs: z.number().check(z.gte(0)),
        errorSummary: z.optional(z.string()),
        id: z.string().check(z.minLength(1)),
        rowCount: z.optional(z.number().check(z.gte(0))),
        startedAt: z.number(),
        statement: z.string(),
        status: z.enum(["ok", "error", "cancelled"]),
      })
    )
  ),
  savedQueries: z.record(
    z.string(),
    z.array(
      z.object({
        createdAt: z.number(),
        id: z.string().check(z.minLength(1)),
        name: z.string(),
        statement: z.string(),
        updatedAt: z.number(),
      })
    )
  ),
  workspaces: z.record(z.string(), sqlWorkspaceSchema),
});
const storedWorkbenchSchema = z.object({
  state: persistedWorkbenchSchema,
  version: z.optional(z.int().check(z.gte(0))),
});

const STORAGE_KEY = "querylane.sql-workbench.v1";
// Every keystroke updates the tab text; writing the whole workbench to
// localStorage once typing pauses keeps serialization off the keystroke path.
const PERSIST_DELAY_MS = 250;
const WRITE_FAILURE_TOAST_ID = "sql-workbench-write-failed";
const MAX_HISTORY_ENTRIES = 100;
const DEFAULT_TAB_TITLE_PREFIX = "Query";

const ID_RADIX = 36;
const ID_RANDOM_START = 2;
const ID_RANDOM_END = 10;

function generateId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  const random = Math.random()
    .toString(ID_RADIX)
    .slice(ID_RANDOM_START, ID_RANDOM_END);
  return `${Date.now().toString(ID_RADIX)}-${random}`;
}

function scopeKey(instanceId: string, databaseId: string): string {
  return `${instanceId}/${databaseId}`;
}

function createTab(
  title: string,
  overrides: Partial<Pick<SqlTab, "savedQueryId" | "text" | "title">> = {}
): SqlTab {
  return {
    createdAt: Date.now(),
    id: generateId(),
    text: "",
    title,
    ...overrides,
  };
}

function defaultWorkspace(): SqlWorkspace {
  const tab = createTab(`${DEFAULT_TAB_TITLE_PREFIX} 1`);
  return { activeTabId: tab.id, nextTabNumber: 2, tabs: [tab] };
}

function workspaceFor(
  workspaces: Record<string, SqlWorkspace>,
  scope: string
): SqlWorkspace {
  return workspaces[scope] ?? defaultWorkspace();
}

function withWorkspace(
  state: SqlWorkbenchState,
  scope: string,
  update: (workspace: SqlWorkspace) => SqlWorkspace
): Pick<SqlWorkbenchState, "workspaces"> {
  return {
    workspaces: {
      ...state.workspaces,
      [scope]: update(workspaceFor(state.workspaces, scope)),
    },
  };
}

function nextActiveTabAfterClose({
  activeTabId,
  closedIndex,
  closedTabId,
  tabs,
}: {
  activeTabId: string;
  closedIndex: number;
  closedTabId: string;
  tabs: SqlTab[];
}): string {
  if (activeTabId !== closedTabId) {
    return activeTabId;
  }
  const neighbour = tabs[Math.min(closedIndex, tabs.length - 1)];
  return neighbour?.id ?? activeTabId;
}

/**
 * localStorage, written once updates pause. A pending write is flushed when
 * the page is hidden so closing the tab mid-typing keeps the draft.
 */
function debouncedLocalStorage(): PersistStorage<PersistedSqlWorkbench> {
  let recoveryWriteBlocked = false;
  let writeFailed = false;
  let pending:
    | { name: string; value: StorageValue<PersistedSqlWorkbench> }
    | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function flush() {
    clearTimeout(timer);
    if (recoveryWriteBlocked) {
      pending = undefined;
      reportInMemorySqlWork();
      return;
    }
    if (pending) {
      try {
        localStorage.setItem(pending.name, JSON.stringify(pending.value));
      } catch {
        writeFailed = true;
        toast.error("SQL changes are only stored in memory", {
          id: WRITE_FAILURE_TOAST_ID,
          duration: Number.POSITIVE_INFINITY,
          description:
            "Keep this tab open and copy your SQL elsewhere. Browser storage could not save your latest SQL changes.",
        });
        return;
      }
      pending = undefined;
      if (writeFailed) {
        writeFailed = false;
        toast.dismiss(WRITE_FAILURE_TOAST_ID);
      }
    }
  }

  if (typeof globalThis !== "undefined") {
    globalThis.addEventListener("pagehide", flush);
  }
  return {
    getItem: (name) => {
      const raw = localStorage.getItem(name);
      if (raw === null) {
        recoveryWriteBlocked = false;
        return null;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        const { state, version } = storedWorkbenchSchema.parse(parsed);
        recoveryWriteBlocked = false;
        return version === undefined ? { state } : { state, version };
      } catch (error) {
        // A mounted workbench creates a fresh workspace automatically. Keep the
        // rejected bytes separately before that first write can replace them.
        recoveryWriteBlocked = true;
        localStorage.setItem(`${name}.recovery`, raw);
        recoveryWriteBlocked = false;
        throw error;
      }
    },
    removeItem: (name) => {
      pending = undefined;
      clearTimeout(timer);
      localStorage.removeItem(name);
      recoveryWriteBlocked = false;
    },
    setItem: (name, value) => {
      if (recoveryWriteBlocked) {
        reportInMemorySqlWork();
        return;
      }
      pending = { name, value };
      clearTimeout(timer);
      timer = setTimeout(flush, PERSIST_DELAY_MS);
    },
  };
}

function reportInMemorySqlWork() {
  toast.error("SQL changes are only stored in memory", {
    id: "sql-workbench-recovery-blocked",
    duration: Number.POSITIVE_INFINITY,
    description:
      "Keep this tab open and copy your SQL elsewhere. Browser storage could not keep a recovery copy.",
  });
}

const useSqlWorkbenchStore = create<SqlWorkbenchState>()(
  persist(
    (set, get) => ({
      addTab: (scope, tab) => {
        const workspace = workspaceFor(get().workspaces, scope);
        const created = createTab(
          tab?.title ??
            `${DEFAULT_TAB_TITLE_PREFIX} ${workspace.nextTabNumber}`,
          { text: tab?.text ?? "" }
        );
        set((state) =>
          withWorkspace(state, scope, (current) => ({
            activeTabId: created.id,
            nextTabNumber: isNonEmptyString(tab?.title)
              ? current.nextTabNumber
              : current.nextTabNumber + 1,
            tabs: [...current.tabs, created],
          }))
        );
        return created.id;
      },
      clearHistory: (scope) => {
        set((state) => ({ history: { ...state.history, [scope]: [] } }));
      },
      closeTab: (scope, tabId) => {
        set((state) =>
          withWorkspace(state, scope, (current) => {
            const index = current.tabs.findIndex((tab) => tab.id === tabId);
            if (index === -1) {
              return current;
            }
            const tabs = current.tabs.filter((tab) => tab.id !== tabId);
            if (tabs.length === 0) {
              const replacement = createTab(
                `${DEFAULT_TAB_TITLE_PREFIX} ${current.nextTabNumber}`
              );
              return {
                activeTabId: replacement.id,
                nextTabNumber: current.nextTabNumber + 1,
                tabs: [replacement],
              };
            }
            return {
              ...current,
              activeTabId: nextActiveTabAfterClose({
                activeTabId: current.activeTabId,
                closedIndex: index,
                closedTabId: tabId,
                tabs,
              }),
              tabs,
            };
          })
        );
      },
      deleteSavedQuery: (scope, id) => {
        set((state) => ({
          savedQueries: {
            ...state.savedQueries,
            [scope]: (state.savedQueries[scope] ?? []).filter(
              (query) => query.id !== id
            ),
          },
          ...withWorkspace(state, scope, (current) => ({
            ...current,
            tabs: current.tabs.map((tab) =>
              tab.savedQueryId === id
                ? { ...tab, savedQueryId: undefined }
                : tab
            ),
          })),
        }));
      },
      ensureWorkspace: (scope) => {
        if (!get().workspaces[scope]) {
          set((state) => withWorkspace(state, scope, (current) => current));
        }
      },
      history: {},
      openSavedQuery: (scope, id): string | undefined => {
        const query = (get().savedQueries[scope] ?? []).find(
          (candidate) => candidate.id === id
        );
        if (!query) {
          return undefined;
        }
        const workspace = workspaceFor(get().workspaces, scope);
        const existing = workspace.tabs.find(
          (tab) => tab.savedQueryId === id && tab.text === query.statement
        );
        if (existing) {
          get().setActiveTab(scope, existing.id);
          return existing.id;
        }
        const created = createTab(query.name, {
          savedQueryId: id,
          text: query.statement,
        });
        set((state) =>
          withWorkspace(state, scope, (current) => ({
            ...current,
            activeTabId: created.id,
            tabs: [...current.tabs, created],
          }))
        );
        return created.id;
      },
      recordHistory: (scope, entry) => {
        set((state) => ({
          history: {
            ...state.history,
            [scope]: [
              { ...entry, id: generateId() },
              ...(state.history[scope] ?? []),
            ].slice(0, MAX_HISTORY_ENTRIES),
          },
        }));
      },
      saveQuery: (scope, input) => {
        const now = Date.now();
        const query: SavedQuery = {
          createdAt: now,
          id: generateId(),
          name: input.name,
          statement: input.statement,
          updatedAt: now,
        };
        set((state) => ({
          savedQueries: {
            ...state.savedQueries,
            [scope]: [query, ...(state.savedQueries[scope] ?? [])],
          },
          ...(isNonEmptyString(input.tabId)
            ? withWorkspace(state, scope, (current) => ({
                ...current,
                tabs: current.tabs.map((tab) =>
                  tab.id === input.tabId
                    ? { ...tab, savedQueryId: query.id, title: query.name }
                    : tab
                ),
              }))
            : {}),
        }));
        return query.id;
      },
      savedQueries: {},
      setActiveTab: (scope, tabId) => {
        set((state) =>
          withWorkspace(state, scope, (current) =>
            current.tabs.some((tab) => tab.id === tabId)
              ? { ...current, activeTabId: tabId }
              : current
          )
        );
      },
      updateTabSchema: (scope, tabId, defaultSchema) => {
        set((state) =>
          withWorkspace(state, scope, (current) => ({
            ...current,
            tabs: current.tabs.map((tab) =>
              tab.id === tabId ? { ...tab, defaultSchema } : tab
            ),
          }))
        );
      },
      updateTabText: (scope, tabId, text) => {
        set((state) =>
          withWorkspace(state, scope, (current) => ({
            ...current,
            tabs: current.tabs.map((tab) =>
              tab.id === tabId ? { ...tab, text } : tab
            ),
          }))
        );
      },
      workspaces: {},
    }),
    {
      name: STORAGE_KEY,
      partialize: (state): PersistedSqlWorkbench => ({
        history: state.history,
        savedQueries: state.savedQueries,
        workspaces: state.workspaces,
      }),
      storage: debouncedLocalStorage(),
      onRehydrateStorage: () => (_state, error) => {
        if (error !== undefined) {
          toast.error("Saved SQL work could not be loaded", {
            description:
              "Check browser storage for recovery data before clearing it.",
          });
          captureException(error);
        }
      },
      // persist stamps version 0. When the persisted shape changes, bump
      // this and add a `migrate` from the previous version.
      version: 0,
    }
  )
);

export type {
  HistoryStatus,
  SavedQuery,
  SqlHistoryEntry,
  SqlTab,
  SqlWorkspace,
};
export { MAX_HISTORY_ENTRIES, scopeKey, useSqlWorkbenchStore };
