// Registration is needed only in WebMCP-capable browsers. Review and undo
// are specific to instance configuration, not every page with WebMCP.
const AGENT_TOOLS_MODULE_PATTERN =
  /(?:node_modules[/\\]@ui-sdk[/\\](?:core[/\\]dist[/\\](?:page[/\\]agent[/\\]|agent\.)|react[/\\]dist[/\\]agent\.)|src[/\\]features[/\\]user-settings[/\\]agent-tools\.)/u;
const AGENT_REVIEW_MODULE_PATTERN =
  /(?:node_modules[/\\]@ui-sdk[/\\](?:core[/\\]dist[/\\](?:page[/\\]history[/\\]|history\.)|react[/\\]dist[/\\]history\.)|src[/\\](?:features[/\\]agent-drafts[/\\](?:agent-draft-panel|agent-draft-session|draft-revisions)\.|components[/\\]querylane-ui[/\\]draft-revisions\.))/u;

function isAgentToolsModulePath(path: string) {
  return (
    AGENT_TOOLS_MODULE_PATTERN.test(path) ||
    AGENT_REVIEW_MODULE_PATTERN.test(path)
  );
}

export {
  AGENT_REVIEW_MODULE_PATTERN,
  AGENT_TOOLS_MODULE_PATTERN,
  isAgentToolsModulePath,
};
