import type { AgentAction } from "@ui-sdk/react/agent";
import { create } from "zustand";
import { useAgentDraftStore } from "@/features/agent-drafts/agent-draft-state";

interface AgentApproval {
  action: AgentAction;
  decide: (approved: boolean) => void;
}

interface AgentAccessState {
  approval: AgentApproval | null;
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
}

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

const requestAgentApproval = async (
  action: AgentAction,
  signal: AbortSignal
) => {
  const state = useAgentAccessStore.getState();

  if (
    !state.enabled ||
    action.confirm !== undefined ||
    signal.aborted ||
    state.approval
  ) {
    return false;
  }

  const { approvalGuard } = useAgentDraftStore.getState();

  if (approvalGuard && !approvalGuard(action)) {
    return false;
  }

  const location = globalThis.location.href;

  const approval = Promise.withResolvers<boolean>();

  let settled = false;

  const decide = (approved: boolean) => {
    if (settled) {
      return;
    }

    settled = true;

    signal.removeEventListener("abort", cancel);

    useAgentAccessStore.setState({ approval: null });

    approval.resolve(
      approved &&
        useAgentAccessStore.getState().enabled &&
        !useAgentDraftStore.getState().reviewPending &&
        globalThis.location.href === location &&
        !signal.aborted &&
        (!approvalGuard || approvalGuard(action))
    );
  };

  const cancel = () => {
    decide(false);
  };

  signal.addEventListener("abort", cancel, { once: true });

  useAgentAccessStore.setState({ approval: { action, decide } });

  return await approval.promise;
};

export { requestAgentApproval, useAgentAccessStore };
