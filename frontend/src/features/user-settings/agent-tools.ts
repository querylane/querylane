import {
  type AgentAction,
  createAgent,
  registerTools,
} from "@ui-sdk/react/agent";
import { elementOf } from "@ui-sdk/react/observe";
import { useAgentDraftStore } from "@/features/agent-drafts/agent-draft-state";
import { useAgentAccessStore } from "./agent-access";

// Allow each supported step immediately. A confirm marker means manual-only
// in Querylane, never permission to answer on the person's behalf.
function canRunAgentAction(action: AgentAction, signal: AbortSignal) {
  if (
    signal.aborted ||
    !useAgentAccessStore.getState().enabled ||
    action.confirm !== undefined
  ) {
    return false;
  }
  const target = elementOf(action.ref);
  if (!target?.isConnected) {
    return false;
  }
  return (
    !target.closest(
      '[data-agent-hidden], [data-agent-confirm], :disabled, [aria-disabled="true"]'
    ) &&
    (useAgentDraftStore.getState().actionGuard?.(action) ?? true)
  );
}

const agent = createAgent({
  allow: (action, { signal }) => canRunAgentAction(action, signal),
});

function allowToolStep(
  action: AgentAction,
  { signal }: { signal: AbortSignal }
) {
  const { loadingDraft } = useAgentDraftStore.getState();
  const target = loadingDraft && elementOf(action.ref);
  if (!(target && loadingDraft.form.contains(target))) {
    return useAgentAccessStore.getState().enabled;
  }
  const location = globalThis.location.href;
  return loadingDraft.ready.promise.then(
    (ready) =>
      ready &&
      globalThis.location.href === location &&
      elementOf(action.ref) === target &&
      canRunAgentAction(action, signal)
  );
}

function registerAgentTools() {
  return registerTools(agent, { allow: allowToolStep });
}

export { agent, canRunAgentAction, registerAgentTools };
