import {
  afterEach,
  beforeEach,
  describe,
  expect,
  rs,
  test,
} from "@rstest/core";
import { toast } from "@ui-sdk/react/toast";
import {
  MAX_HISTORY_ENTRIES,
  scopeKey,
  useSqlWorkbenchStore,
} from "@/features/sql-workbench/sql-workbench-store";

const SCOPE = scopeKey("local", "postgres");
const STORAGE_KEY = "querylane.sql-workbench.v1";
const WRITE_FAILURE_TOAST_ID = "sql-workbench-write-failed";
const IN_MEMORY_SQL_TITLE = "SQL changes are only stored in memory";
const PERSIST_DELAY_MS = 250;

function store() {
  return useSqlWorkbenchStore.getState();
}

function stubLocalStorage(overrides: {
  getItem?: (name: string, original: Storage) => string | null;
  setItem?: (name: string, value: string, original: Storage) => void;
}) {
  const storage = localStorage;
  const stubbed: Storage = {
    get length() {
      return storage.length;
    },
    clear: storage.clear.bind(storage),
    getItem(name) {
      return overrides.getItem
        ? overrides.getItem(name, storage)
        : storage.getItem(name);
    },
    key: storage.key.bind(storage),
    removeItem: storage.removeItem.bind(storage),
    setItem(name, value) {
      if (overrides.setItem) {
        overrides.setItem(name, value, storage);
        return;
      }
      storage.setItem(name, value);
    },
  };
  rs.stubGlobal("localStorage", stubbed);
  return {
    mockRestore() {
      rs.stubGlobal("localStorage", storage);
    },
  };
}

beforeEach(() => {
  useSqlWorkbenchStore.persist.clearStorage();
  toast.dismiss();
  localStorage.clear();
  useSqlWorkbenchStore.setState({
    history: {},
    savedQueries: {},
    workspaces: {},
  });
});

describe("tabs", () => {
  test("creates a numbered tab and activates it", () => {
    const first = store().addTab(SCOPE);
    const second = store().addTab(SCOPE);
    const workspace = store().workspaces[SCOPE];
    expect(workspace?.tabs.map((tab) => tab.title)).toEqual([
      "Query 1",
      "Query 2",
      "Query 3",
    ]);
    expect(workspace?.activeTabId).toBe(second);
    expect(first).not.toBe(second);
  });

  test("keeps drafts per tab and per scope", () => {
    const tabId = store().addTab(SCOPE);
    store().updateTabText(SCOPE, tabId, "select 1");
    const otherScope = scopeKey("local", "analytics");
    const otherTab = store().addTab(otherScope);
    store().updateTabText(otherScope, otherTab, "select 2");

    expect(
      store().workspaces[SCOPE]?.tabs.find((tab) => tab.id === tabId)?.text
    ).toBe("select 1");
    expect(
      store().workspaces[otherScope]?.tabs.find((tab) => tab.id === otherTab)
        ?.text
    ).toBe("select 2");
  });

  test("activates the neighbour when the active tab closes and never leaves zero tabs", () => {
    const a = store().addTab(SCOPE);
    const b = store().addTab(SCOPE);
    store().setActiveTab(SCOPE, a);
    store().closeTab(SCOPE, a);
    expect(store().workspaces[SCOPE]?.activeTabId).toBe(b);

    const remaining = store().workspaces[SCOPE]?.tabs ?? [];
    for (const tab of remaining) {
      store().closeTab(SCOPE, tab.id);
    }
    const workspace = store().workspaces[SCOPE];
    expect(workspace?.tabs).toHaveLength(1);
    expect(workspace?.activeTabId).toBe(workspace?.tabs[0]?.id);
  });
});

describe("history", () => {
  test("prepends entries and caps the list", () => {
    for (let index = 0; index < MAX_HISTORY_ENTRIES + 5; index += 1) {
      store().recordHistory(SCOPE, {
        durationMs: index,
        startedAt: index,
        statement: `select ${index}`,
        status: "ok",
      });
    }
    const history = store().history[SCOPE] ?? [];
    expect(history).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(history[0]?.statement).toBe(`select ${MAX_HISTORY_ENTRIES + 4}`);
  });

  test("clears history for one scope only", () => {
    const otherScope = scopeKey("local", "analytics");
    store().recordHistory(SCOPE, {
      durationMs: 1,
      startedAt: 1,
      statement: "select 1",
      status: "ok",
    });
    store().recordHistory(otherScope, {
      durationMs: 1,
      startedAt: 1,
      statement: "select 2",
      status: "error",
    });
    store().clearHistory(SCOPE);
    expect(store().history[SCOPE]).toEqual([]);
    expect(store().history[otherScope]).toHaveLength(1);
  });
});

describe("saved queries", () => {
  test("saves a query, links the tab and reopens it without duplicating tabs", () => {
    const tabId = store().addTab(SCOPE);
    store().updateTabText(SCOPE, tabId, "select now()");
    const { id: savedId } = store().saveQuery(SCOPE, {
      name: "Current time",
      statement: "select now()",
      tabId,
    });

    const tab = store().workspaces[SCOPE]?.tabs.find((t) => t.id === tabId);
    expect(tab).toMatchObject({ savedQueryId: savedId, title: "Current time" });

    expect(store().openSavedQuery(SCOPE, savedId)).toBe(tabId);
    expect(store().workspaces[SCOPE]?.tabs).toHaveLength(2);

    store().updateTabText(SCOPE, tabId, "select now() -- edited");
    const reopened = store().openSavedQuery(SCOPE, savedId);
    expect(reopened).not.toBe(tabId);
    expect(store().workspaces[SCOPE]?.tabs).toHaveLength(3);
  });

  test("unlinks tabs when a saved query is deleted", () => {
    const tabId = store().addTab(SCOPE);
    const { id: savedId } = store().saveQuery(SCOPE, {
      name: "x",
      statement: "select 1",
      tabId,
    });
    store().deleteSavedQuery(SCOPE, savedId);
    expect(store().savedQueries[SCOPE]).toEqual([]);
    expect(
      store().workspaces[SCOPE]?.tabs.find((t) => t.id === tabId)?.savedQueryId
    ).toBeUndefined();
  });
});

describe("ordinary SQL persistence failures", () => {
  beforeEach(() => {
    globalThis.dispatchEvent(new Event("pagehide"));
    rs.useFakeTimers();
  });

  afterEach(() => {
    rs.restoreAllMocks();
    rs.unstubAllGlobals();
    useSqlWorkbenchStore.persist.clearStorage();
    toast.dismiss();
    rs.useRealTimers();
  });

  test.each(["debounce", "pagehide"] as const)(
    "warns on %s quota failure, preserves durable bytes, and recovers on the next successful save",
    async (trigger) => {
      const tabId = store().addTab(SCOPE);
      store().updateTabText(SCOPE, tabId, "select 1");
      const otherScope = scopeKey("local", "analytics");
      const otherTab = store().addTab(otherScope, { text: "select 10" });
      globalThis.dispatchEvent(new Event("pagehide"));
      const previousBytes = localStorage.getItem(STORAGE_KEY);
      expect(previousBytes).not.toBeNull();

      const notify = rs.spyOn(toast, "error");
      const dismiss = rs.spyOn(toast, "dismiss");
      const report = rs.fn();
      rs.stubGlobal("reportError", report);
      const storageWrite = stubLocalStorage({
        setItem(name, value, original) {
          if (name === STORAGE_KEY) {
            throw new DOMException(
              "Storage quota exceeded",
              "QuotaExceededError"
            );
          }
          original.setItem(name, value);
        },
      });

      try {
        store().updateTabText(SCOPE, tabId, "select 2");
        expect(() => {
          if (trigger === "debounce") {
            rs.advanceTimersByTime(PERSIST_DELAY_MS);
          } else {
            globalThis.dispatchEvent(new Event("pagehide"));
          }
        }).not.toThrow();
        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith(
          IN_MEMORY_SQL_TITLE,
          expect.objectContaining({
            description:
              "Keep this browser tab open and copy your SQL elsewhere. Browser storage is full — clear query history or close unused query tabs to save again.",
            duration: Number.POSITIVE_INFINITY,
            id: WRITE_FAILURE_TOAST_ID,
          })
        );
        const saved = store().saveQuery(SCOPE, {
          name: "Draft",
          statement: "select 2",
          tabId,
        });
        expect(saved.persisted).toBe(false);
        expect(localStorage.getItem(STORAGE_KEY)).toBe(previousBytes);
        expect(
          store().workspaces[SCOPE]?.tabs.find((tab) => tab.id === tabId)?.text
        ).toBe("select 2");

        storageWrite.mockRestore();
        globalThis.dispatchEvent(new Event("pagehide"));
        expect(dismiss).toHaveBeenCalledWith(WRITE_FAILURE_TOAST_ID);
        await useSqlWorkbenchStore.persist.rehydrate();
        expect(
          store().workspaces[SCOPE]?.tabs.find((tab) => tab.id === tabId)?.text
        ).toBe("select 2");

        store().updateTabText(SCOPE, tabId, "select 3");
        globalThis.dispatchEvent(new Event("pagehide"));
        await useSqlWorkbenchStore.persist.rehydrate();
        expect(
          store().workspaces[SCOPE]?.tabs.find((tab) => tab.id === tabId)?.text
        ).toBe("select 3");
        expect(store().savedQueries[SCOPE]?.[0]?.statement).toBe("select 2");
        expect(
          store().workspaces[otherScope]?.tabs.find(
            (tab) => tab.id === otherTab
          )?.text
        ).toBe("select 10");

        // A later failure after recovery warns again cleanly.
        const secondFailure = stubLocalStorage({
          setItem() {
            throw new DOMException(
              "Storage quota exceeded",
              "QuotaExceededError"
            );
          },
        });
        try {
          store().updateTabText(SCOPE, tabId, "select 4");
          rs.advanceTimersByTime(PERSIST_DELAY_MS);
          expect(notify).toHaveBeenCalledTimes(2);
        } finally {
          secondFailure.mockRestore();
        }
      } finally {
        storageWrite.mockRestore();
      }
    }
  );

  test("deduplicates repeated rapid edit failures and persists the newest draft upon recovery", async () => {
    const tabId = store().addTab(SCOPE);
    store().updateTabText(SCOPE, tabId, "select 'durable'");
    globalThis.dispatchEvent(new Event("pagehide"));
    const previousBytes = localStorage.getItem(STORAGE_KEY);
    expect(previousBytes).not.toBeNull();

    const notify = rs.spyOn(toast, "error");
    const dismiss = rs.spyOn(toast, "dismiss");
    const previousReportError = Object.getOwnPropertyDescriptor(
      globalThis,
      "reportError"
    );
    const reported = rs.fn();
    Object.defineProperty(globalThis, "reportError", {
      configurable: true,
      value: reported,
      writable: true,
    });
    const storageWrite = stubLocalStorage({
      setItem() {
        throw new DOMException("Storage quota exceeded", "QuotaExceededError");
      },
    });

    try {
      for (let edit = 1; edit <= 5; edit += 1) {
        store().updateTabText(SCOPE, tabId, `select 'draft ${edit}'`);
        rs.advanceTimersByTime(PERSIST_DELAY_MS);
      }
      globalThis.dispatchEvent(new Event("pagehide"));

      expect(notify).toHaveBeenCalledTimes(1);
      expect(reported).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem(STORAGE_KEY)).toBe(previousBytes);
      expect(
        store().workspaces[SCOPE]?.tabs.find((tab) => tab.id === tabId)?.text
      ).toBe("select 'draft 5'");

      storageWrite.mockRestore();
      globalThis.dispatchEvent(new Event("pagehide"));
      expect(dismiss).toHaveBeenCalledTimes(1);
      expect(dismiss).toHaveBeenCalledWith(WRITE_FAILURE_TOAST_ID);

      await useSqlWorkbenchStore.persist.rehydrate();
      expect(
        store().workspaces[SCOPE]?.tabs.find((tab) => tab.id === tabId)?.text
      ).toBe("select 'draft 5'");
    } finally {
      storageWrite.mockRestore();
      if (previousReportError) {
        Object.defineProperty(globalThis, "reportError", previousReportError);
      } else {
        Reflect.deleteProperty(globalThis, "reportError");
      }
    }
  });

  test("recovers automatically when clearing query history brings the payload under quota", async () => {
    const tabId = store().addTab(SCOPE);
    store().updateTabText(SCOPE, tabId, "select 1");
    for (let index = 0; index < 10; index += 1) {
      store().recordHistory(SCOPE, {
        durationMs: 1,
        startedAt: index,
        statement: `select '${"x".repeat(120)}' -- ${index}`,
        status: "ok",
      });
    }
    globalThis.dispatchEvent(new Event("pagehide"));
    const durableBytes = localStorage.getItem(STORAGE_KEY);
    expect(durableBytes).not.toBeNull();
    const maxBytes = (durableBytes?.length ?? 0) + 20;

    const notify = rs.spyOn(toast, "error");
    const dismiss = rs.spyOn(toast, "dismiss");
    const report = rs.fn();
    rs.stubGlobal("reportError", report);
    const storageWrite = stubLocalStorage({
      setItem(name, value, original) {
        if (name === STORAGE_KEY && value.length > maxBytes) {
          throw new DOMException(
            "Storage quota exceeded",
            "QuotaExceededError"
          );
        }
        original.setItem(name, value);
      },
    });

    try {
      const longDraft = `select '${"y".repeat(200)}'`;
      store().updateTabText(SCOPE, tabId, longDraft);
      rs.advanceTimersByTime(PERSIST_DELAY_MS);
      expect(notify).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem(STORAGE_KEY)).toBe(durableBytes);

      store().clearHistory(SCOPE);
      rs.advanceTimersByTime(PERSIST_DELAY_MS);
      expect(dismiss).toHaveBeenCalledWith(WRITE_FAILURE_TOAST_ID);

      await useSqlWorkbenchStore.persist.rehydrate();
      expect(
        store().workspaces[SCOPE]?.tabs.find((tab) => tab.id === tabId)?.text
      ).toBe(longDraft);
      expect(store().history[SCOPE]).toEqual([]);
    } finally {
      storageWrite.mockRestore();
    }
  });
});

describe("disabled and generic browser storage failures", () => {
  beforeEach(() => {
    globalThis.dispatchEvent(new Event("pagehide"));
    rs.useFakeTimers();
  });

  afterEach(() => {
    rs.restoreAllMocks();
    rs.unstubAllGlobals();
    useSqlWorkbenchStore.persist.clearStorage();
    toast.dismiss();
    rs.useRealTimers();
  });

  test("handles SecurityError on getItem and setItem without bogus recovery warnings or toast storms", async () => {
    const notify = rs.spyOn(toast, "error");
    const report = rs.fn();
    rs.stubGlobal("reportError", report);
    const blockedStorage = stubLocalStorage({
      getItem() {
        throw new DOMException("Storage access denied", "SecurityError");
      },
      setItem() {
        throw new DOMException("Storage access denied", "SecurityError");
      },
    });

    try {
      await useSqlWorkbenchStore.persist.rehydrate();
      const tabId = store().addTab(SCOPE);
      store().updateTabText(SCOPE, tabId, "select 'private mode'");
      expect(() => {
        rs.advanceTimersByTime(PERSIST_DELAY_MS);
        globalThis.dispatchEvent(new Event("pagehide"));
      }).not.toThrow();

      expect(notify).toHaveBeenCalledTimes(1);
      expect(notify).toHaveBeenCalledWith(
        IN_MEMORY_SQL_TITLE,
        expect.objectContaining({
          description:
            "Keep this browser tab open and copy your SQL elsewhere. Browser storage is blocked or unavailable in this browser context.",
          duration: Number.POSITIVE_INFINITY,
          id: WRITE_FAILURE_TOAST_ID,
        })
      );
      expect(
        store().workspaces[SCOPE]?.tabs.find((tab) => tab.id === tabId)?.text
      ).toBe("select 'private mode'");
    } finally {
      blockedStorage.mockRestore();
    }
  });

  test("survives a throwing globalThis.localStorage getter across read, write, and clear", async () => {
    const notify = rs.spyOn(toast, "error");
    const report = rs.fn();
    rs.stubGlobal("reportError", report);
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      "localStorage"
    );
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("localStorage disabled", "SecurityError");
      },
    });

    try {
      await useSqlWorkbenchStore.persist.rehydrate();
      const tabId = store().addTab(SCOPE);
      store().updateTabText(SCOPE, tabId, "select 'blocked getter'");
      expect(() => {
        rs.advanceTimersByTime(PERSIST_DELAY_MS);
        globalThis.dispatchEvent(new Event("pagehide"));
        useSqlWorkbenchStore.persist.clearStorage();
      }).not.toThrow();

      expect(notify).toHaveBeenCalledTimes(1);
      expect(notify).toHaveBeenCalledWith(
        IN_MEMORY_SQL_TITLE,
        expect.objectContaining({
          description:
            "Keep this browser tab open and copy your SQL elsewhere. Browser storage is blocked or unavailable in this browser context.",
          id: WRITE_FAILURE_TOAST_ID,
        })
      );
      expect(
        store().workspaces[SCOPE]?.tabs.find((tab) => tab.id === tabId)?.text
      ).toBe("select 'blocked getter'");
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(globalThis, "localStorage", originalDescriptor);
      }
    }
  });

  test("handles generic synchronous storage errors and Firefox quota error names", () => {
    const notify = rs.spyOn(toast, "error");
    const dismiss = rs.spyOn(toast, "dismiss");
    const report = rs.fn();
    rs.stubGlobal("reportError", report);
    const tabId = store().addTab(SCOPE);

    const genericError = stubLocalStorage({
      setItem() {
        throw new Error("disk I/O failure");
      },
    });
    try {
      store().updateTabText(SCOPE, tabId, "select 'io error'");
      expect(() => {
        rs.advanceTimersByTime(PERSIST_DELAY_MS);
      }).not.toThrow();
      expect(notify).toHaveBeenCalledWith(
        IN_MEMORY_SQL_TITLE,
        expect.objectContaining({
          description:
            "Keep this browser tab open and copy your SQL elsewhere. Browser storage could not save your latest SQL changes.",
          id: WRITE_FAILURE_TOAST_ID,
        })
      );
    } finally {
      genericError.mockRestore();
    }

    const firefoxQuota = stubLocalStorage({
      setItem() {
        throw new DOMException(
          "Persistent storage maximum size reached",
          "NS_ERROR_DOM_QUOTA_REACHED"
        );
      },
    });
    try {
      store().updateTabText(SCOPE, tabId, "select 'firefox quota'");
      rs.advanceTimersByTime(PERSIST_DELAY_MS);
      expect(notify).toHaveBeenLastCalledWith(
        IN_MEMORY_SQL_TITLE,
        expect.objectContaining({
          description:
            "Keep this browser tab open and copy your SQL elsewhere. Browser storage is full — clear query history or close unused query tabs to save again.",
          id: WRITE_FAILURE_TOAST_ID,
        })
      );
    } finally {
      firefoxQuota.mockRestore();
    }

    useSqlWorkbenchStore.persist.clearStorage();
    expect(dismiss).toHaveBeenCalledWith(WRITE_FAILURE_TOAST_ID);
  });

  test("re-warns on the next failed save after the operator dismisses the warning toast", () => {
    const notify = rs.spyOn(toast, "error");
    const report = rs.fn();
    rs.stubGlobal("reportError", report);
    const tabId = store().addTab(SCOPE);
    const storageWrite = stubLocalStorage({
      setItem() {
        throw new DOMException("Storage quota exceeded", "QuotaExceededError");
      },
    });

    try {
      store().updateTabText(SCOPE, tabId, "select 'first unsaved'");
      rs.advanceTimersByTime(PERSIST_DELAY_MS);
      expect(notify).toHaveBeenCalledTimes(1);

      // Dismissing the toast clears the toast deduplication gate so a subsequent
      // failed save warns again rather than remaining silent for the session.
      toast.dismiss(WRITE_FAILURE_TOAST_ID);

      store().updateTabText(SCOPE, tabId, "select 'still unsaved'");
      rs.advanceTimersByTime(PERSIST_DELAY_MS);
      expect(notify).toHaveBeenCalledTimes(2);
    } finally {
      storageWrite.mockRestore();
    }
  });
});

describe("persisted workbench validation", () => {
  test("does not overwrite rejected work if its recovery copy exceeds storage quota", async () => {
    const failure = new DOMException(
      "Storage quota exceeded",
      "QuotaExceededError"
    );
    const report = rs.fn();
    rs.stubGlobal("reportError", report);
    const key = "querylane.sql-workbench.v1";
    const raw = JSON.stringify({ version: 0, state: { workspaces: "broken" } });
    const storage = localStorage;
    storage.setItem(key, raw);
    const notify = rs.spyOn(toast, "error");
    const quotaLimitedStorage: Storage = {
      get length() {
        return storage.length;
      },
      clear: storage.clear.bind(storage),
      getItem: storage.getItem.bind(storage),
      key: storage.key.bind(storage),
      removeItem: storage.removeItem.bind(storage),
      setItem(name, value) {
        if (name.endsWith(".recovery")) {
          throw failure;
        }
        storage.setItem(name, value);
      },
    };
    rs.stubGlobal("localStorage", quotaLimitedStorage);
    try {
      await useSqlWorkbenchStore.persist.rehydrate();
      expect(report).toHaveBeenCalledExactlyOnceWith(failure);

      store().ensureWorkspace(SCOPE);
      const tabId = store().workspaces[SCOPE]?.activeTabId;
      if (tabId === undefined) {
        throw new Error("Expected active tab");
      }
      store().updateTabText(SCOPE, tabId, "SELECT 1;");
      store().updateTabText(SCOPE, tabId, "SELECT 2;");
      globalThis.dispatchEvent(new Event("pagehide"));
      expect(storage.getItem(key)).toBe(raw);
      const recoveryBlockedCalls = notify.mock.calls.filter(
        ([title]) => title === IN_MEMORY_SQL_TITLE
      );
      expect(recoveryBlockedCalls).toHaveLength(1);

      // Dismissing the recovery-blocked warning allows the next edit to warn again.
      toast.dismiss("sql-workbench-recovery-blocked");
      store().updateTabText(SCOPE, tabId, "SELECT 3;");
      expect(
        notify.mock.calls.filter(([title]) => title === IN_MEMORY_SQL_TITLE)
      ).toHaveLength(2);
    } finally {
      rs.unstubAllGlobals();
      storage.clear();
      await useSqlWorkbenchStore.persist.rehydrate();
    }
  });

  test("blocks writes over unread storage after a startup read failure until rehydration or reset", async () => {
    rs.useFakeTimers();
    const key = "querylane.sql-workbench.v1";
    const existingDraft = JSON.stringify({
      state: {
        history: {},
        savedQueries: {},
        workspaces: {
          [SCOPE]: {
            activeTabId: "tab-existing",
            nextTabNumber: 2,
            tabs: [
              {
                createdAt: 1,
                id: "tab-existing",
                text: "SELECT 'unread draft';",
                title: "Query 1",
              },
            ],
          },
        },
      },
      version: 0,
    });
    localStorage.setItem(key, existingDraft);
    const notify = rs.spyOn(toast, "error");
    const dismiss = rs.spyOn(toast, "dismiss");
    const report = rs.fn();
    rs.stubGlobal("reportError", report);
    let failedOnce = false;
    const getSpy = stubLocalStorage({
      getItem(name, original) {
        if (!failedOnce) {
          failedOnce = true;
          throw new DOMException(
            "Storage temporarily blocked",
            "SecurityError"
          );
        }
        return original.getItem(name);
      },
    });

    try {
      await useSqlWorkbenchStore.persist.rehydrate();
      expect(notify).toHaveBeenCalledTimes(1);

      // Even after localStorage becomes writable again, editing the blank
      // in-memory workspace must not overwrite the unread draft or dismiss the warning.
      const tabId = store().addTab(SCOPE);
      store().updateTabText(SCOPE, tabId, "SELECT 'blank replacement';");
      rs.advanceTimersByTime(PERSIST_DELAY_MS);
      const saved = store().saveQuery(SCOPE, {
        name: "Replacement",
        statement: "SELECT 'blank replacement';",
        tabId,
      });
      expect(saved.persisted).toBe(false);
      globalThis.dispatchEvent(new Event("pagehide"));

      expect(localStorage.getItem(key)).toBe(existingDraft);
      expect(dismiss).not.toHaveBeenCalledWith(WRITE_FAILURE_TOAST_ID);

      // A successful rehydrate restores the unread draft and clears the warning.
      await useSqlWorkbenchStore.persist.rehydrate();
      expect(dismiss).toHaveBeenCalledWith(WRITE_FAILURE_TOAST_ID);
      expect(store().workspaces[SCOPE]?.tabs[0]?.text).toBe(
        "SELECT 'unread draft';"
      );
    } finally {
      rs.useRealTimers();
      getSpy.mockRestore();
      rs.unstubAllGlobals();
      localStorage.clear();
      await useSqlWorkbenchStore.persist.rehydrate();
    }
  });
  test("rejects malformed stored data without replacing drafts or deleting recovery bytes", async () => {
    const report = rs.fn();
    rs.stubGlobal("reportError", report);
    const tabId = store().addTab(SCOPE);
    store().updateTabText(SCOPE, tabId, "SELECT 'keep this draft'");
    const before = store().workspaces;
    const raw = JSON.stringify({
      version: 0,
      state: { history: {}, savedQueries: {}, workspaces: "broken" },
    });
    localStorage.setItem("querylane.sql-workbench.v1", raw);

    await useSqlWorkbenchStore.persist.rehydrate();

    expect(store().workspaces).toEqual(before);
    expect(localStorage.getItem("querylane.sql-workbench.v1")).toBe(raw);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.lastCall?.[0]).toMatchObject({
      issues: [
        {
          code: "invalid_type",
          expected: "record",
          path: ["state", "workspaces"],
        },
      ],
    });
  });
});
