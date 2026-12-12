import { elementOf } from "@ui-sdk/core/observe";
import type { AgentAction } from "@ui-sdk/react/agent";
import { create } from "zustand";
import { useAgentDraftStore } from "@/features/agent-drafts/agent-draft-state";
import { isRecord } from "@/lib/value-guards";

interface AgentApproval {
  action: AgentAction;
  decide: (approved: boolean) => void;
}

interface AgentAccessState {
  approval: AgentApproval | null;
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
}

// Supported browsers register by default. The browser entry point turns this
// off before rendering if there is no native tool host.
const useAgentAccessStore = create<AgentAccessState>()((set, get) => ({
  approval: null,
  enabled: true,
  setEnabled(enabled) {
    get().approval?.decide(false);
    set({ enabled });
    if (!enabled) {
      useAgentDraftStore.getState().clearDraft?.();
      useAgentDraftStore.setState({ activity: [], approvalGuard: null });
    }
  },
}));

function supportsWebMcp() {
  try {
    const context =
      "modelContext" in document ? document.modelContext : undefined;
    return isRecord(context) && typeof context["registerTool"] === "function";
  } catch {
    // A browser policy can deny access to the experimental API.
    return false;
  }
}

function canApprove(target: Element | undefined): target is Element {
  return (
    target?.isConnected === true &&
    !target.closest(
      '[data-agent-hidden]:not([data-agent-hidden="false"]), [data-agent-confirm], :disabled, [aria-disabled="true"]'
    )
  );
}

function requestAgentApproval(action: AgentAction, signal: AbortSignal) {
  const state = useAgentAccessStore.getState();
  const target = elementOf(action.ref);
  // Approval belongs to one mounted control, never a replacement with the
  // same label on the same route. Database writes and SQL stay manual.
  if (
    !(state.enabled && canApprove(target)) ||
    action.confirm !== undefined ||
    signal.aborted ||
    state.approval
  ) {
    return Promise.resolve(false);
  }
  const { approvalGuard } = useAgentDraftStore.getState();
  if (approvalGuard && !approvalGuard(action)) {
    return Promise.resolve(false);
  }
  const location = globalThis.location.href;
  return new Promise<boolean>((resolve) => {
    let settled = false;
    function decide(approved: boolean) {
      if (settled) {
        return;
      }
      settled = true;
      signal.removeEventListener("abort", cancel);
      useAgentAccessStore.setState({ approval: null });
      resolve(
        approved &&
          useAgentAccessStore.getState().enabled &&
          canApprove(target) &&
          elementOf(action.ref) === target &&
          globalThis.location.href === location &&
          !signal.aborted &&
          (!approvalGuard || approvalGuard(action))
      );
    }
    function cancel() {
      decide(false);
    }
    signal.addEventListener("abort", cancel, { once: true });
    useAgentAccessStore.setState({ approval: { action, decide } });
  });
}

export { requestAgentApproval, supportsWebMcp, useAgentAccessStore };
