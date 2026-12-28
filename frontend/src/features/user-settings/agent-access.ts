import { create } from "zustand";
import { useAgentDraftStore } from "@/features/agent-drafts/agent-draft-state";
import { isRecord } from "@/lib/value-guards";

interface AgentAccessState {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
}

// The browser entry point disables the integration before rendering if there
// is no native tool host. A disabled tab keeps no draft or activity history.
const useAgentAccessStore = create<AgentAccessState>()((set) => ({
  enabled: true,
  setEnabled(enabled) {
    set({ enabled });
    if (!enabled) {
      useAgentDraftStore.getState().clearDraft?.();
      useAgentDraftStore.setState({ activity: [], actionGuard: null });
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

export { supportsWebMcp, useAgentAccessStore };
