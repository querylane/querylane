import { afterEach, expect, test } from "@rstest/core";
import { act, render, screen } from "@testing-library/react";
import { toast } from "@ui-sdk/react/toast";
import { $ZodError } from "zod/v4/core";
import { Toaster } from "@/components/ui/feedback/toast";
import {
  scopeKey,
  useSqlWorkbenchStore,
} from "@/features/sql-workbench/workspace/store";
import { consumeObservedConsoleError } from "../../../../test.console-guard";

const STORAGE_KEY = "querylane.sql-workbench.v1";

afterEach(() => {
  useSqlWorkbenchStore.setState(useSqlWorkbenchStore.getInitialState(), true);

  useSqlWorkbenchStore.persist.clearStorage();

  localStorage.removeItem(`${STORAGE_KEY}.recovery`);
});

const loadRejectedWorkspace = async (rejected: string) => {
  localStorage.setItem(STORAGE_KEY, rejected);

  const view = render(<Toaster />);

  try {
    await act(async () => {
      await useSqlWorkbenchStore.persist.rehydrate();
    });

    const messages = screen.getByRole("region", {
      name: "Notifications",
    }).textContent;

    expect(messages).toContain("Saved SQL work could not be loaded");

    expect(messages).toContain(
      "Check browser storage for recovery data before clearing it."
    );
  } finally {
    view.unmount();

    toast.dismiss();
  }
};

test("recovers a workspace whose active tab is missing and persists new drafts without losing recovery data", async () => {
  const scope = scopeKey("local", "postgres");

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

  await loadRejectedWorkspace(rejected);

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

  expect(
    consumeObservedConsoleError(
      (value) =>
        value instanceof $ZodError &&
        value.issues.some(
          (issue) =>
            issue.code === "custom" &&
            issue.message === "The active SQL tab is missing" &&
            issue.path.join(".") === `state.workspaces.${scope}`
        )
    )
  ).toBe(true);
});

test("rejects malformed stored data without replacing drafts or deleting recovery bytes", async () => {
  const scope = scopeKey("local", "postgres");

  const tabId = useSqlWorkbenchStore.getState().addTab(scope);

  useSqlWorkbenchStore
    .getState()
    .updateTabText(scope, tabId, "SELECT 'keep this draft'");

  const before = useSqlWorkbenchStore.getState().workspaces;

  const raw = JSON.stringify({
    version: 0,
    state: { history: {}, savedQueries: {}, workspaces: "broken" },
  });

  await loadRejectedWorkspace(raw);

  expect(useSqlWorkbenchStore.getState().workspaces).toEqual(before);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
  expect(localStorage.getItem(`${STORAGE_KEY}.recovery`)).toBe(raw);

  expect(
    consumeObservedConsoleError(
      (value) =>
        value instanceof $ZodError &&
        value.issues.some(
          (issue) =>
            issue.code === "invalid_type" &&
            issue.expected === "record" &&
            issue.path.join(".") === "state.workspaces"
        )
    )
  ).toBe(true);
});
