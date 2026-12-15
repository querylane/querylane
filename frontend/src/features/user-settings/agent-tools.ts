import { createAgent, registerTools } from "@ui-sdk/react/agent";
import { requestAgentApproval, useAgentAccessStore } from "./agent-access";

const agent = createAgent({
  allow: async (action, { signal }) =>
    await requestAgentApproval(action, signal),
});

const registerAgentTools = () =>
  registerTools(agent, {
    allow: () => useAgentAccessStore.getState().enabled,
  });

export { agent, registerAgentTools };
