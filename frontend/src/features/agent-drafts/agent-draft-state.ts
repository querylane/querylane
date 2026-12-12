import type { AgentAction } from "@ui-sdk/react/agent";
import { create } from "zustand";

interface UiActivity {
  component: string;
  id: number;
  key: string;
  label: string;
  reason: string;
  source: string;
}
interface AgentDraftState {
  actionGuard: ((action: AgentAction) => boolean) | null;
  activity: UiActivity[];
  clearDraft: (() => void) | null;
  loadingDraft: {
    form: HTMLElement;
    ready: PromiseWithResolvers<boolean>;
  } | null;
}
const useAgentDraftStore = create<AgentDraftState>()(() => ({
  activity: [],
  actionGuard: null,
  clearDraft: null,
  loadingDraft: null,
}));

// The form is usable before its lazy history chunk arrives. Only WebMCP edits
// within this form need to wait for the first change to be undoable.
function bindDraftForm(form: HTMLDivElement | null) {
  if (!form || useAgentDraftStore.getState().clearDraft) {
    return undefined;
  }
  const loadingDraft = { form, ready: Promise.withResolvers<boolean>() };
  useAgentDraftStore.setState({ loadingDraft });
  return () => {
    if (useAgentDraftStore.getState().loadingDraft === loadingDraft) {
      useAgentDraftStore.setState({ loadingDraft: null });
      loadingDraft.ready.resolve(false);
    }
  };
}

export type { UiActivity };
export { bindDraftForm, useAgentDraftStore };
