const AGENT_TOOLS_MODULE_PATTERN =
  /(?:node_modules[/\\]@ui-sdk[/\\](?:core[/\\]dist[/\\](?:page[/\\](?:agent|history)[/\\]|(?:agent|history)\.)|react[/\\]dist[/\\](?:agent|history)\.)|src[/\\]features[/\\](?:user-settings[/\\]agent-tools\.|agent-drafts[/\\](?:agent-draft-panel|agent-draft-session|draft-revisions|revision-picker)\.))/u;

const isAgentToolsModulePath = (path: string) =>
  AGENT_TOOLS_MODULE_PATTERN.test(path);

export { AGENT_TOOLS_MODULE_PATTERN, isAgentToolsModulePath };
