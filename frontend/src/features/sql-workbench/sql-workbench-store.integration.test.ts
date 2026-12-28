import { afterEach, expect, rs, test } from "@rstest/core";
import { toast } from "@ui-sdk/react/toast";
import {
  scopeKey,
  useSqlWorkbenchStore,
} from "@/features/sql-workbench/sql-workbench-store";

const STORAGE_KEY = "querylane.sql-workbench.v1";

afterEach(async () => {
  rs.restoreAllMocks();
  rs.unstubAllGlobals();
  useSqlWorkbenchStore.persist.clearStorage();
  toast.dismiss();
  localStorage.clear();
  await useSqlWorkbenchStore.persist.rehydrate();
});

test("recovers a workspace whose active tab is missing and persists new drafts without losing recovery data", async () => {
  const scope = scopeKey("local", "postgres");
  const report = rs.fn();
  rs.stubGlobal("reportError", report);
  const rejected = JSON.stringify({
    version: 0,
    state: {
      history: {},
      savedQueries: {},
      workspaces: {
        [scope]: {
          activeTabId: "deleted-tab",
          nextTabNumber: 2,
          tabs: [
            {
              createdAt: 1,
              id: "saved-tab",
              text: "SELECT 'recover this draft'",
              title: "Query 1",
            },
          ],
        },
      },
    },
  });
  localStorage.setItem(STORAGE_KEY, rejected);

  await useSqlWorkbenchStore.persist.rehydrate();
  useSqlWorkbenchStore.getState().ensureWorkspace(scope);

  const workspace = useSqlWorkbenchStore.getState().workspaces[scope];
  expect(workspace?.tabs).toHaveLength(1);
  expect(workspace?.tabs[0]).toMatchObject({ text: "", title: "Query 1" });
  expect(workspace?.activeTabId).toBe(workspace?.tabs[0]?.id);
  expect(localStorage.getItem(`${STORAGE_KEY}.recovery`)).toBe(rejected);

  if (!workspace) {
    throw new Error("Expected a recovered workspace");
  }
  useSqlWorkbenchStore
    .getState()
    .updateTabText(scope, workspace.activeTabId, "SELECT 'new draft'");
  globalThis.dispatchEvent(new Event("pagehide"));
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null")).toMatchObject(
    {
      version: 0,
      state: {
        workspaces: {
          [scope]: {
            activeTabId: workspace.activeTabId,
            tabs: [{ text: "SELECT 'new draft'", title: "Query 1" }],
          },
        },
      },
    }
  );
  expect(localStorage.getItem(`${STORAGE_KEY}.recovery`)).toBe(rejected);
  expect(report).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      issues: [
        {
          code: "custom",
          message: "The active SQL tab is missing",
          path: ["state", "workspaces", scope],
        },
      ],
    })
  );
});

test("deduplicates toast versions in the real toaster queue across repeated storage failures and dismisses on recovery", async () => {
  const scope = scopeKey("local", "postgres");
  const tabId = useSqlWorkbenchStore.getState().addTab(scope);
  useSqlWorkbenchStore.getState().updateTabText(scope, tabId, "SELECT 1;");
  globalThis.dispatchEvent(new Event("pagehide"));
  const durableBytes = localStorage.getItem(STORAGE_KEY);
  expect(durableBytes).not.toBeNull();

  const report = rs.fn();
  rs.stubGlobal("reportError", report);
  const storage = localStorage;
  const stubbedStorage: Storage = {
    get length() {
      return storage.length;
    },
    clear: storage.clear.bind(storage),
    getItem: storage.getItem.bind(storage),
    key: storage.key.bind(storage),
    removeItem: storage.removeItem.bind(storage),
    setItem() {
      throw new DOMException("Storage quota exceeded", "QuotaExceededError");
    },
  };
  rs.stubGlobal("localStorage", stubbedStorage);

  try {
    for (let index = 1; index <= 5; index += 1) {
      useSqlWorkbenchStore
        .getState()
        .updateTabText(scope, tabId, `SELECT ${index + 1};`);
      globalThis.dispatchEvent(new Event("pagehide"));
    }

    const activeToasts = toast
      .toasts()
      .filter((item) => item.id === "sql-workbench-write-failed");
    expect(activeToasts).toHaveLength(1);
    expect(activeToasts[0]).toMatchObject({
      duration: Number.POSITIVE_INFINITY,
      id: "sql-workbench-write-failed",
      priority: "assertive",
      title: "SQL changes are only stored in memory",
      type: "error",
      version: 1,
    });
    expect(storage.getItem(STORAGE_KEY)).toBe(durableBytes);

    // Dismissing the warning must allow the next failed flush to notify again.
    toast.dismiss("sql-workbench-write-failed");
    expect(
      toast.toasts().filter((item) => item.id === "sql-workbench-write-failed")
    ).toHaveLength(0);
    useSqlWorkbenchStore.getState().updateTabText(scope, tabId, "SELECT 6;");
    globalThis.dispatchEvent(new Event("pagehide"));
    const reemitted = toast
      .toasts()
      .filter((item) => item.id === "sql-workbench-write-failed");
    expect(reemitted).toHaveLength(1);
    expect(reemitted[0]).toMatchObject({ version: 1 });

    rs.stubGlobal("localStorage", storage);
    globalThis.dispatchEvent(new Event("pagehide"));
    expect(
      toast.toasts().filter((item) => item.id === "sql-workbench-write-failed")
    ).toHaveLength(0);

    await useSqlWorkbenchStore.persist.rehydrate();
    expect(
      useSqlWorkbenchStore
        .getState()
        .workspaces[scope]?.tabs.find((tab) => tab.id === tabId)?.text
    ).toBe("SELECT 6;");
  } finally {
    rs.stubGlobal("localStorage", storage);
  }
});
