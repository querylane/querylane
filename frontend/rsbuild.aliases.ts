import { version as redactCompatibilityVersion } from "@tanstack/redact";

type ReactRenderer = "react" | "redact";

// Exact aliases preserve subpath resolution and one renderer across dependencies.
// Keep Redact's packaged feature registration intact; no nano/feature stripping.
const REDACT_ALIASES = {
  react: "@tanstack/redact",
  "react/compiler-runtime": "@tanstack/redact/compiler-runtime",
  "react/jsx-dev-runtime": "@tanstack/redact/jsx-dev-runtime",
  "react/jsx-runtime": "@tanstack/redact/jsx-runtime",
  "react-dom": "@tanstack/redact/dom",
  "react-dom/client": "@tanstack/redact/dom-client",
  "react-dom/server": "@tanstack/redact/server",
  "react-dom/test-utils": "@tanstack/redact/dom-test-utils",
  scheduler: "@tanstack/redact/scheduler",
  "use-sync-external-store": "@tanstack/redact",
  "use-sync-external-store/with-selector": "@tanstack/redact",
  "use-sync-external-store/with-selector.js": "@tanstack/redact",
  "use-sync-external-store/shim": "@tanstack/redact",
  "use-sync-external-store/shim/index.js": "@tanstack/redact",
  "use-sync-external-store/shim/with-selector": "@tanstack/redact",
  "use-sync-external-store/shim/with-selector.js": "@tanstack/redact",
} satisfies Record<string, string>;

interface RendererConfig {
  aliases: Record<string, string>;
  buildCacheKey: string;
  renderer: ReactRenderer;
}

function resolveRenderer(
  env: Readonly<Record<string, string | undefined>>
): RendererConfig {
  const renderer = (env["QUERYLANE_RENDERER"] ?? "") || "react";
  if (renderer === "react") {
    return { aliases: {}, buildCacheKey: "renderer-react", renderer };
  }
  if (renderer !== "redact") {
    throw new Error('QUERYLANE_RENDERER must be "react" or "redact"');
  }
  if (env["QUERYLANE_REACT_PROFILE"] === "1") {
    throw new Error("React profiling requires the native React renderer");
  }
  return {
    aliases: Object.fromEntries(
      Object.entries(REDACT_ALIASES).map(([specifier, target]) => [
        `${specifier}$`,
        target,
      ])
    ),
    buildCacheKey: `renderer-redact-react-${redactCompatibilityVersion}`,
    renderer,
  };
}

export { type ReactRenderer, resolveRenderer };
