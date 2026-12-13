import { expect, test } from "@rstest/core";
import { requestAgentApproval, useAgentAccessStore } from "./agent-access";

test("an approval cannot follow the agent onto another route", async () => {
  const store = useAgentAccessStore.getState();
  const wasEnabled = store.enabled;
  const originalHref = globalThis.location.href;
  const originalState: unknown = globalThis.history.state;

  store.setEnabled(true);

  try {
    const result = requestAgentApproval(
      { ref: "name", component: "input", action: "setValue", args: ["Stale"] },
      new AbortController().signal
    );

    const { approval } = useAgentAccessStore.getState();

    if (!approval) {
      throw new Error("Expected pending approval");
    }

    globalThis.history.replaceState(null, "", "/another-instance");

    expect(globalThis.location.href).not.toBe(originalHref);

    approval.decide(true);

    expect(await result).toBe(false);

    expect(useAgentAccessStore.getState().approval).toBeNull();
  } finally {
    globalThis.history.replaceState(originalState, "", originalHref);

    store.setEnabled(wasEnabled);
  }
});
