import { page } from "@rstest/browser";
import { expect, rs, test } from "@rstest/core";
import { useState } from "react";
import { render } from "@/__tests__/render-ui";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { isRecord } from "@/lib/value-guards";
import { useAgentAccessStore } from "./agent-access";
import { agent } from "./agent-tools";
import { useWebMcp } from "./use-web-mcp";

const AGENT_ACCESS_BUTTON = /agent access/iu;

function isActTool(
  tool: unknown
): tool is { name: "act"; execute: (input: unknown) => unknown } {
  return (
    isRecord(tool) &&
    tool["name"] === "act" &&
    typeof tool["execute"] === "function"
  );
}

function AgentAccessFixture() {
  useWebMcp();
  const [name, setName] = useState("Original");
  return (
    <Input aria-label="Connection name" onValueChange={setName} value={name} />
  );
}

test("webMCP tools register by default, edits run immediately, and revoking unregisters them", async () => {
  const previous = Object.getOwnPropertyDescriptor(document, "modelContext");
  const unregisterTool = rs.fn<() => void>();
  const registerTool = rs.fn<
    (tool: unknown, options: { signal: AbortSignal }) => Promise<void>
  >((_tool, { signal }) => {
    signal.addEventListener(
      "abort",
      () => {
        unregisterTool();
      },
      { once: true }
    );
    return Promise.resolve();
  });
  Object.defineProperty(document, "modelContext", {
    configurable: true,
    value: { registerTool, unregisterTool },
  });
  useAgentAccessStore.setState(useAgentAccessStore.getInitialState());
  const mounted = await render(<AgentAccessFixture />);
  try {
    expect(useAgentAccessStore.getState().enabled).toBe(true);
    await expect
      .element(page.getByRole("button", { name: AGENT_ACCESS_BUTTON }))
      .not.toBeAttached();
    await expect.poll(() => registerTool.mock.calls.length).toBe(3);
    const actTool = registerTool.mock.calls
      .map(([tool]) => tool)
      .find((tool) => isActTool(tool));
    if (!actTool) {
      throw new Error("Expected the registered WebMCP act tool");
    }
    const rename = {
      steps: [
        { ref: "Connection name", action: "setValue", args: ["Updated draft"] },
      ],
    };
    const outcome = await actTool.execute(rename);
    expect(isRecord(outcome) && outcome["ok"] === true).toBe(true);
    const input = page.getByRole("textbox", { name: "Connection name" });
    await expect.element(input).toHaveValue("Updated draft");
    await expect.element(page.getByRole("dialog")).not.toBeAttached();
    useAgentAccessStore.getState().setEnabled(false);
    await expect.poll(() => unregisterTool.mock.calls.length).toBe(3);
    const stale = await actTool.execute({
      steps: [
        { ref: "Connection name", action: "setValue", args: ["Stale edit"] },
      ],
    });
    expect(stale).toMatchObject({ ok: false });
    await expect.element(input).toHaveValue("Updated draft");
  } finally {
    await mounted.unmount();
    useAgentAccessStore.getState().setEnabled(false);
    if (previous) {
      Object.defineProperty(document, "modelContext", previous);
    } else {
      Reflect.deleteProperty(document, "modelContext");
    }
  }
});

function DialogConnectionName() {
  const [name, setName] = useState("Original");
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button">Edit draft</Button>} />
      <DialogContent>
        <DialogTitle>Connection draft</DialogTitle>
        <Input
          aria-label="Draft connection name"
          onValueChange={setName}
          value={name}
        />
      </DialogContent>
    </Dialog>
  );
}

test("a WebMCP edit keeps focus in the existing dialog without opening another", async () => {
  useAgentAccessStore.getState().setEnabled(true);
  const mounted = await render(<DialogConnectionName />);
  try {
    await page.getByRole("button", { name: "Edit draft" }).click();
    const input = page.getByRole("textbox", { name: "Draft connection name" });
    await input.focus();
    const result = agent.act({
      steps: [
        {
          ref: "Draft connection name",
          action: "setValue",
          args: ["Updated draft"],
        },
      ],
    });
    await expect(result).resolves.toMatchObject({ ok: true });
    await expect.element(page.getByRole("dialog")).toHaveCount(1);
    await expect
      .element(page.getByRole("dialog", { name: "Connection draft" }))
      .toBeVisible();
    await expect.element(input).toHaveValue("Updated draft");
    await expect.element(input).toBeFocused();
  } finally {
    await mounted.unmount();
    useAgentAccessStore.getState().setEnabled(false);
  }
});

test("queries can inspect a closed SDK section and restore it without a prompt", async () => {
  useAgentAccessStore.getState().setEnabled(true);
  const mounted = await render(
    <Collapsible>
      <CollapsibleTrigger>Connection settings</CollapsibleTrigger>
      <CollapsibleContent>
        <Input aria-label="Draft region" defaultValue="West" />
      </CollapsibleContent>
    </Collapsible>
  );
  try {
    const trigger = page.getByRole("button", { name: "Connection settings" });
    await expect.element(trigger).toHaveAttribute("aria-expanded", "false");
    const found = await agent.query({ text: "Draft region", closed: true });
    expect(found).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: "Draft region", value: "West" }),
      ])
    );
    await expect.element(trigger).toHaveAttribute("aria-expanded", "false");
    await expect.element(page.getByRole("dialog")).not.toBeAttached();
  } finally {
    await mounted.unmount();
    useAgentAccessStore.getState().setEnabled(false);
  }
});
