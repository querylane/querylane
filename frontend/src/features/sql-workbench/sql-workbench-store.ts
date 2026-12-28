import { toast } from "@ui-sdk/react/toast";
import { useSyncExternalStore } from "react";
import { en } from "zod/locales";
import { type ZodMiniType, z } from "zod/mini";
import { create } from "zustand";
import {
  type PersistStorage,
  persist,
  type StorageValue,
} from "zustand/middleware";
import { captureException } from "@/lib/diagnostics";
import { isNonEmptyString, isRecord } from "@/lib/value-guards";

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
  ) => { id: string; persisted: boolean };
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
const historyEntrySchema = z.object({
  durationMs: z.number().check(z.gte(0)),
  errorSummary: z.optional(z.string()),
  id: z.string().check(z.minLength(1)),
  rowCount: z.optional(z.number().check(z.gte(0))),
  startedAt: z.number(),
  statement: z.string(),
  status: z.enum(["ok", "error", "cancelled"]),
});
const savedQuerySchema = z.object({
  createdAt: z.number(),
  id: z.string().check(z.minLength(1)),
  name: z.string(),
  statement: z.string(),
  updatedAt: z.number(),
});
const persistedWorkbenchSchema: ZodMiniType<PersistedSqlWorkbench> = z.object({
  history: z.record(z.string(), z.array(historyEntrySchema)),
  savedQueries: z.record(z.string(), z.array(savedQuerySchema)),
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
const RECOVERY_BLOCKED_TOAST_ID = "sql-workbench-recovery-blocked";
const WRITE_FAILURE_TOAST_ID = "sql-workbench-write-failed";
const IN_MEMORY_SQL_TITLE = "SQL changes are only stored in memory";
const MAX_HISTORY_ENTRIES = 100;
const DEFAULT_TAB_TITLE_PREFIX = "Query";

type StorageFailureReason = "quota" | "unavailable" | "unknown";
type PersistenceWarningReason = StorageFailureReason | "recovery-blocked";

interface SqlPersistenceWarning {
  description: string;
  reason: PersistenceWarningReason;
}

const RECOVERY_BLOCKED_DESCRIPTION =
  "Keep this browser tab open and copy your SQL elsewhere. Browser storage could not keep a recovery copy.";

const WRITE_FAILURE_DESCRIPTIONS: Record<StorageFailureReason, string> = {
  quota:
    "Keep this browser tab open and copy your SQL elsewhere. Browser storage is full — clear query history or close unused query tabs to save again.",
  unavailable:
    "Keep this browser tab open and copy your SQL elsewhere. Browser storage is blocked or unavailable in this browser context.",
  unknown:
    "Keep this browser tab open and copy your SQL elsewhere. Browser storage could not save your latest SQL changes.",
};

let activePersistenceWarning: SqlPersistenceWarning | null = null;
const persistenceWarningListeners = new Set<() => void>();

function setPersistenceWarning(next: SqlPersistenceWarning | null) {
  if (
    activePersistenceWarning?.reason === next?.reason &&
    activePersistenceWarning?.description === next?.description
  ) {
    return;
  }
  activePersistenceWarning = next;
  for (const listener of persistenceWarningListeners) {
    listener();
  }
}

function subscribePersistenceWarning(listener: () => void): () => void {
  persistenceWarningListeners.add(listener);
  return () => {
    persistenceWarningListeners.delete(listener);
  };
}

function getPersistenceWarningSnapshot(): SqlPersistenceWarning | null {
  return activePersistenceWarning;
}

function useSqlPersistenceWarning(): SqlPersistenceWarning | null {
  return useSyncExternalStore(
    subscribePersistenceWarning,
    getPersistenceWarningSnapshot,
    getPersistenceWarningSnapshot
  );
}

function storageErrorName(error: unknown): string | undefined {
  if (error instanceof Error) {
    return error.name;
  }
  if (isRecord(error) && typeof error["name"] === "string") {
    return error["name"];
  }
  return undefined;
}

function classifyStorageError(error: unknown): StorageFailureReason {
  const name = storageErrorName(error);
  if (name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED") {
    return "quota";
  }
  if (name === "SecurityError") {
    return "unavailable";
  }
  return "unknown";
}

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

function parseStoredWorkbench(
  raw: string
): StorageValue<PersistedSqlWorkbench> {
  const parsed: unknown = JSON.parse(raw);
  const { state, version } = storedWorkbenchSchema.parse(parsed);
  return version === undefined ? { state } : { state, version };
}

function getBrowserLocalStorage(): Storage {
  const storage: Storage | undefined = globalThis.localStorage;
  if (storage === undefined) {
    throw new DOMException("Browser storage is unavailable", "SecurityError");
  }
  return storage;
}

/**
 * localStorage, written once updates pause. A pending write is flushed when
 * the page is hidden so closing the tab mid-typing keeps the draft.
 */
function debouncedLocalStorage(): PersistStorage<PersistedSqlWorkbench> & {
  flush: () => boolean;
  retryUnreadKey: () => void;
} {
  let recoveryWriteBlocked = false;
  let recoveryBlockedReported = false;
  let readFailureError: unknown;
  let writeFailureReason: StorageFailureReason | undefined;
  let reportedExceptionReason: StorageFailureReason | undefined;
  let pending:
    | { name: string; value: StorageValue<PersistedSqlWorkbench> }
    | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function clearWriteFailure() {
    reportedExceptionReason = undefined;
    setPersistenceWarning(null);
    if (writeFailureReason !== undefined) {
      writeFailureReason = undefined;
      toast.dismiss(WRITE_FAILURE_TOAST_ID);
    }
  }

  function reportWriteFailure(error: unknown) {
    const reason = classifyStorageError(error);
    const description = WRITE_FAILURE_DESCRIPTIONS[reason];
    setPersistenceWarning({ description, reason });
    if (reportedExceptionReason !== reason) {
      reportedExceptionReason = reason;
      captureException(error);
    }
    if (writeFailureReason === reason) {
      return;
    }
    writeFailureReason = reason;
    toast.error(IN_MEMORY_SQL_TITLE, {
      description,
      duration: Number.POSITIVE_INFINITY,
      id: WRITE_FAILURE_TOAST_ID,
      onDismiss: () => {
        if (writeFailureReason === reason) {
          writeFailureReason = undefined;
        }
      },
    });
  }

  function clearRecoveryBlocked() {
    recoveryWriteBlocked = false;
    if (activePersistenceWarning?.reason === "recovery-blocked") {
      setPersistenceWarning(null);
    }
    if (recoveryBlockedReported) {
      recoveryBlockedReported = false;
      toast.dismiss(RECOVERY_BLOCKED_TOAST_ID);
    }
  }

  function reportRecoveryBlocked() {
    setPersistenceWarning({
      description: RECOVERY_BLOCKED_DESCRIPTION,
      reason: "recovery-blocked",
    });
    if (recoveryBlockedReported) {
      return;
    }
    recoveryBlockedReported = true;
    toast.error(IN_MEMORY_SQL_TITLE, {
      description: RECOVERY_BLOCKED_DESCRIPTION,
      duration: Number.POSITIVE_INFINITY,
      id: RECOVERY_BLOCKED_TOAST_ID,
      onDismiss: () => {
        recoveryBlockedReported = false;
      },
    });
  }

  // A manual Save may recover from a transient read failure, but it must
  // never replace a workspace we did not load.
  function retryUnreadKey() {
    if (readFailureError === undefined) {
      return;
    }
    try {
      if (getBrowserLocalStorage().getItem(STORAGE_KEY) === null) {
        readFailureError = undefined;
      }
    } catch (error) {
      readFailureError = error;
    }
  }

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (readFailureError !== undefined) {
      pending = undefined;
      reportWriteFailure(readFailureError);
      return false;
    }
    if (recoveryWriteBlocked) {
      pending = undefined;
      reportRecoveryBlocked();
      return false;
    }
    if (!pending) {
      return false;
    }
    try {
      getBrowserLocalStorage().setItem(
        pending.name,
        JSON.stringify(pending.value)
      );
    } catch (error) {
      reportWriteFailure(error);
      return false;
    }
    pending = undefined;
    clearWriteFailure();
    return true;
  }

  if (
    typeof globalThis !== "undefined" &&
    typeof globalThis.addEventListener === "function"
  ) {
    globalThis.addEventListener("pagehide", flush);
  }
  return {
    flush,
    retryUnreadKey,
    getItem: (name) => {
      let raw: string | null;
      try {
        raw = getBrowserLocalStorage().getItem(name);
      } catch (error) {
        readFailureError = error;
        reportWriteFailure(error);
        return null;
      }
      readFailureError = undefined;
      if (raw === null) {
        clearRecoveryBlocked();
        clearWriteFailure();
        return null;
      }
      try {
        const value = parseStoredWorkbench(raw);
        clearRecoveryBlocked();
        clearWriteFailure();
        return value;
      } catch (error) {
        // A mounted workbench creates a fresh workspace automatically. Keep the
        // rejected bytes separately before that first write can replace them.
        recoveryWriteBlocked = true;
        getBrowserLocalStorage().setItem(`${name}.recovery`, raw);
        clearRecoveryBlocked();
        throw error;
      }
    },
    removeItem: (name) => {
      pending = undefined;
      clearTimeout(timer);
      timer = undefined;
      try {
        getBrowserLocalStorage().removeItem(name);
      } catch (error) {
        reportWriteFailure(error);
        return;
      }
      readFailureError = undefined;
      clearRecoveryBlocked();
      clearWriteFailure();
    },
    setItem: (name, value) => {
      if (readFailureError !== undefined) {
        reportWriteFailure(readFailureError);
        return;
      }
      if (recoveryWriteBlocked) {
        reportRecoveryBlocked();
        return;
      }
      pending = { name, value };
      clearTimeout(timer);
      timer = setTimeout(flush, PERSIST_DELAY_MS);
    },
  };
}

const workbenchStorage = debouncedLocalStorage();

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
        workbenchStorage.retryUnreadKey();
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
        return { id: query.id, persisted: workbenchStorage.flush() };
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
      storage: workbenchStorage,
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
  SqlPersistenceWarning,
  SqlTab,
  SqlWorkspace,
};
export {
  MAX_HISTORY_ENTRIES,
  scopeKey,
  useSqlPersistenceWarning,
  useSqlWorkbenchStore,
};
