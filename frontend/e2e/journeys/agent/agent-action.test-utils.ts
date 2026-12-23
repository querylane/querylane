import type { Page } from "playwright/test";

export interface AgentStep {
  action: string;
  args?: unknown[];
  ref: string;
}

export const askAgent = async (
  page: Page,
  steps: AgentStep[],
  decide: () => Promise<void>
) => {
  const action: Promise<unknown> = page.webmcp.callTool("act", { steps });

  const [outcome] = await Promise.all([action, decide()]);

  return outcome;
};
