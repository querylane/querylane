import { beforeEach, expect, rs, test } from "@rstest/core";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { DataValuePreviewDialog } from "@/components/data-grid/table-data-grid/data-value-preview-dialog";
import { PasswordInput } from "@/components/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAgentDraftStore } from "@/features/agent-drafts/agent-draft-state";
import { supportsWebMcp, useAgentAccessStore } from "./agent-access";
import { agent, canRunAgentAction } from "./agent-tools";

const rename = {
  steps: [
    { ref: "Connection display name", action: "setValue", args: ["New name"] },
  ],
};

function ConnectionName() {
  const [value, setValue] = useState("Original name");
  return (
    <Input
      aria-label="Connection display name"
      onValueChange={setValue}
      value={value}
    />
  );
}

function mountedRef() {
  render(<ConnectionName />);
  const control = agent
    .snapshot()
    .find((entry) => entry.label === "Connection display name");
  if (!control) {
    throw new Error("Expected a registered connection field");
  }
  return control.ref;
}

beforeEach(() => {
  useAgentAccessStore.getState().setEnabled(false);
});

test("denied access to the browser tool host does not block startup", () => {
  const previous = Object.getOwnPropertyDescriptor(document, "modelContext");
  Object.defineProperty(document, "modelContext", {
    configurable: true,
    get() {
      throw new DOMException("Blocked by policy", "SecurityError");
    },
  });
  try {
    expect(supportsWebMcp()).toBe(false);
  } finally {
    if (previous) {
      Object.defineProperty(document, "modelContext", previous);
    } else {
      Reflect.deleteProperty(document, "modelContext");
    }
  }
});

test("agent access is on by default and refuses every action once switched off", async () => {
  expect(useAgentAccessStore.getInitialState().enabled).toBe(true);
  render(<ConnectionName />);
  const result = await agent.act(rename);
  expect(result.ok).toBe(false);
  expect(useAgentAccessStore.getState().enabled).toBe(false);
  expect(
    screen.getByRole("textbox", { name: "Connection display name" })
  ).toHaveProperty("value", "Original name");
});

test("an allowed edit updates the controlled field without a prompt", async () => {
  useAgentAccessStore.getState().setEnabled(true);
  render(<ConnectionName />);
  await act(async () => {
    await expect(agent.act(rename)).resolves.toMatchObject({ ok: true });
  });
  expect(screen.getByRole("textbox")).toHaveProperty("value", "New name");
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("revoking access in a batch stops the next step", async () => {
  useAgentAccessStore.getState().setEnabled(true);
  const later = rs.fn();
  render(
    <>
      <Button
        onClick={() => {
          useAgentAccessStore.getState().setEnabled(false);
        }}
        type="button"
      >
        Revoke
      </Button>
      <Button onClick={later} type="button">
        Next action
      </Button>
    </>
  );
  await act(async () => {
    await expect(
      agent.act({
        steps: [
          { ref: "Revoke", action: "press" },
          { ref: "Next action", action: "press" },
        ],
      })
    ).resolves.toMatchObject({ ok: false, error: { step: 1 } });
  });
  expect(useAgentAccessStore.getState().enabled).toBe(false);
  expect(later).not.toHaveBeenCalled();
});

test("a remembered ref cannot bypass a replacement’s manual-only policy", async () => {
  useAgentAccessStore.getState().setEnabled(true);
  const onChange = rs.fn();
  const { rerender } = render(
    <Switch
      aria-label="Direct grants"
      checked={true}
      key="original"
      onCheckedChange={onChange}
    />
  );
  const original = agent
    .snapshot()
    .find((entry) => entry.label === "Direct grants");
  if (!original) {
    throw new Error("Expected a mounted switch");
  }
  // The SDK can map remembered refs to a returning component by label.
  // A request still has to pass the current control's policy.
  rerender(
    <Switch
      aria-label="Direct grants"
      checked={true}
      data-agent-confirm="Manual override"
      key="replacement"
      onCheckedChange={onChange}
    />
  );
  await expect(
    agent.act({
      steps: [{ ref: original.ref, action: "setChecked", args: [false] }],
    })
  ).resolves.toMatchObject({ ok: false });
  expect(onChange).not.toHaveBeenCalled();
});

test.each([
  "data-agent-hidden",
  "data-agent-confirm",
  "disabled",
  "aria-disabled",
])("rechecks the live %s marker before executing a step", (marker) => {
  useAgentAccessStore.getState().setEnabled(true);
  const action = {
    ref: mountedRef(),
    component: "base-input",
    action: "setValue",
    args: ["New name"],
  };
  const { signal } = new AbortController();
  expect(canRunAgentAction(action, signal)).toBe(true);
  screen.getByRole("textbox").setAttribute(marker, "true");
  expect(canRunAgentAction(action, signal)).toBe(false);
});

test("secret values stay redacted when visible and query results are absent", async () => {
  const { unmount } = render(
    <>
      <PasswordInput aria-label="Server password" value="private-secret" />
      <section data-agent-hidden={true}>
        <Input aria-label="Query results" readOnly={true} value="private-row" />
      </section>
    </>
  );
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "Show password" }));
  expect(screen.getByLabelText("Server password").getAttribute("type")).toBe(
    "text"
  );
  const snapshot = JSON.stringify(agent.snapshot());
  expect(snapshot).toContain("[redacted]");
  expect(snapshot).not.toContain("private-secret");
  expect(snapshot).not.toContain("private-row");
  expect(snapshot).not.toContain("Query results");
  unmount();
  expect(JSON.stringify(agent.snapshot())).not.toContain("private-secret");
  expect(JSON.stringify(agent.snapshot())).not.toContain("private-row");
});

test("destructive actions never execute through the bridge", async () => {
  useAgentAccessStore.getState().setEnabled(true);
  const handleDelete = rs.fn();
  render(
    <Button onClick={handleDelete} type="button" variant="destructive">
      Delete database forever
    </Button>
  );
  const result = await agent.act({
    steps: [{ ref: "Delete database forever", action: "press" }],
  });
  expect(result.ok).toBe(false);
  expect(handleDelete).not.toHaveBeenCalled();
});

test("full-value result dialogs stay outside the agent snapshot", async () => {
  render(
    <DataValuePreviewDialog
      columnName="private_notes"
      format="text"
      isTruncated={false}
      onOpenChange={() => undefined}
      open={true}
      raw="private-result"
      rawType="text"
    >
      private-result
    </DataValuePreviewDialog>
  );
  await screen.findByRole("dialog", { name: "private_notes text" });
  const snapshot = JSON.stringify(agent.snapshot());
  expect(snapshot).not.toContain("private_notes");
  expect(snapshot).not.toContain("private-result");
  expect(snapshot).not.toContain("Copy text");
});

test("an aborted request does not change the draft", async () => {
  useAgentAccessStore.getState().setEnabled(true);
  render(<ConnectionName />);
  const controller = new AbortController();
  controller.abort();
  await expect(
    agent.act(rename, { signal: controller.signal })
  ).resolves.toMatchObject({
    ok: false,
  });
  expect(screen.getByRole("textbox")).toHaveProperty("value", "Original name");
});

test("manual-only actions and an invalidated draft guard cannot auto-run", () => {
  useAgentAccessStore.getState().setEnabled(true);
  const action = {
    ref: mountedRef(),
    component: "instance-draft",
    action: "setDisplayName",
    args: ["Before"],
  };
  const { signal } = new AbortController();
  expect(
    canRunAgentAction({ ...action, confirm: "Save changes" }, signal)
  ).toBe(false);
  expect(canRunAgentAction(action, AbortSignal.abort())).toBe(false);
  let current = "Preview";
  useAgentDraftStore.setState({ actionGuard: () => current === "Preview" });
  try {
    expect(canRunAgentAction(action, signal)).toBe(true);
    current = "Later human edit";
    expect(canRunAgentAction(action, signal)).toBe(false);
  } finally {
    useAgentDraftStore.setState({ actionGuard: null });
  }
});
