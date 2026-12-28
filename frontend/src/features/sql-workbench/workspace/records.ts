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

export type {
  SavedQuery,
  SqlHistoryEntry,
  SqlTab,
  SqlWorkbenchState,
  SqlWorkspace,
};
