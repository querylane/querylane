import { toast } from "@ui-sdk/react/toast";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  SavedQuery,
  SqlTab,
  SqlWorkbenchState,
  SqlWorkspace,
} from "@/features/sql-workbench/workspace/records";
import type { PersistedSqlWorkbench } from "@/features/sql-workbench/workspace/storage";
import {
  debouncedLocalStorage,
  STORAGE_KEY,
} from "@/features/sql-workbench/workspace/storage";
import { captureException } from "@/lib/diagnostics";
import { isNonEmptyString } from "@/lib/value-guards";

const MAX_HISTORY_ENTRIES = 100;

const DEFAULT_TAB_TITLE_PREFIX = "Query";

const ID_RADIX = 36;

const ID_RANDOM_START = 2;

const ID_RANDOM_END = 10;

const generateId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  const random = Math.random()
    .toString(ID_RADIX)
    .slice(ID_RANDOM_START, ID_RANDOM_END);

  return `${Date.now().toString(ID_RADIX)}-${random}`;
};

const scopeKey = (instanceId: string, databaseId: string) =>
  `${instanceId}/${databaseId}`;

const createTab = (
  title: string,
  overrides: Partial<Pick<SqlTab, "savedQueryId" | "text" | "title">> = {}
) =>
  ({
    createdAt: Date.now(),
    id: generateId(),
    text: "",
    title,
    ...overrides,
  }) satisfies SqlTab;

const defaultWorkspace = () => {
  const tab = createTab(`${DEFAULT_TAB_TITLE_PREFIX} 1`);

  return {
    activeTabId: tab.id,
    nextTabNumber: 2,
    tabs: [tab],
  } satisfies SqlWorkspace;
};

const workspaceFor = (
  workspaces: Record<string, SqlWorkspace>,
  scope: string
) => workspaces[scope] ?? defaultWorkspace();

const withWorkspace = (
  state: SqlWorkbenchState,
  scope: string,
  update: (workspace: SqlWorkspace) => SqlWorkspace
) =>
  ({
    workspaces: {
      ...state.workspaces,
      [scope]: update(workspaceFor(state.workspaces, scope)),
    },
  }) satisfies Pick<SqlWorkbenchState, "workspaces">;

const nextActiveTabAfterClose = ({
  activeTabId,
  closedIndex,
  closedTabId,
  tabs,
}: {
  activeTabId: string;
  closedIndex: number;
  closedTabId: string;
  tabs: SqlTab[];
}) => {
  if (activeTabId !== closedTabId) {
    return activeTabId;
  }

  const neighbour = tabs[Math.min(closedIndex, tabs.length - 1)];

  return neighbour?.id ?? activeTabId;
};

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
      openSavedQuery: (scope, id) => {
        const query = (get().savedQueries[scope] ?? []).find(
          (candidate) => candidate.id === id
        );

        const openQuery = (saved: SavedQuery) => {
          const workspace = workspaceFor(get().workspaces, scope);

          const existing = workspace.tabs.find(
            (tab) => tab.savedQueryId === id && tab.text === saved.statement
          );

          if (existing) {
            get().setActiveTab(scope, existing.id);

            return existing.id;
          }

          const created = createTab(saved.name, {
            savedQueryId: id,
            text: saved.statement,
          });

          set((state) =>
            withWorkspace(state, scope, (current) => ({
              ...current,
              activeTabId: created.id,
              tabs: [...current.tabs, created],
            }))
          );

          return created.id;
        };

        return query && openQuery(query);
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
      partialize: (state) =>
        ({
          history: state.history,
          savedQueries: state.savedQueries,
          workspaces: state.workspaces,
        }) satisfies PersistedSqlWorkbench,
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
      version: 0,
    }
  )
);

export { MAX_HISTORY_ENTRIES, scopeKey, useSqlWorkbenchStore };
