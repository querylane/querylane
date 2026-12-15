import type { Rspack, SplitChunksConfig } from "@rsbuild/core";
import { AGENT_TOOLS_MODULE_PATTERN } from "./quality/bundles/agent-bundle-contract";
import { isNonEmptyString } from "./src/lib/value-guards";

const KIB = 1024;
const ENFORCED_SPLIT_SIZE_KIB = 80;
const MAX_ASYNC_CHUNK_REQUESTS = 30;
const MAX_INITIAL_CHUNK_REQUESTS = 20;
const MIN_SPLIT_SIZE_KIB = 8;

const managedChunkCacheGroups = {
  agentTools: {
    chunks: "async",
    name: "agent-tools",
    priority: 35,
    reuseExistingChunk: true,
    test: AGENT_TOOLS_MODULE_PATTERN,
  },
  databaseVisualization: {
    chunks: "async",
    name: "database-visualization",
    priority: 30,
    reuseExistingChunk: true,
    test: /[/\\]node_modules[/\\](?:@xyflow|d3-[^/\\]+)[/\\]/u,
  },
  dataGrid: {
    chunks: "async",
    name: "data-grid",
    priority: 32,
    reuseExistingChunk: true,
    test: /[/\\]node_modules[/\\]react-data-grid[/\\]/u,
  },
  formValidation: {
    chunks: "async",
    name: "form-validation",
    priority: 20,
    reuseExistingChunk: true,
    test: /[/\\]node_modules[/\\]@bufbuild[/\\](?:protovalidate|cel|cel-spec)[/\\]/u,
  },
  protobufRpc: {
    chunks: "async",
    name: "protobuf",
    priority: 20,
    reuseExistingChunk: true,
    test: /[/\\]node_modules[/\\](?:@bufbuild[/\\]protobuf|@connectrpc[/\\][^/\\]+)[/\\]/u,
  },
  sharedAsyncStyles: {
    chunks: "async",
    minChunks: 2,
    minSize: 0,
    name: "shared-async-styles",
    priority: 40,
    reuseExistingChunk: true,
    type: "css/mini-extract",
  },
  sharedUi: {
    chunks: "async",
    minChunks: 2,
    name: "shared-ui",
    priority: 28,
    reuseExistingChunk: true,
    test: /[/\\]src[/\\]components[/\\]ui[/\\]/u,
  },
  sqlEditor: {
    chunks: "async",
    name: "sql-editor",
    priority: 31,
    reuseExistingChunk: true,
    test: /[/\\]node_modules[/\\](?:(?:@codemirror|@lezer|@marijn|crelt|style-mod|w3c-keyname)[/\\]|@ui-sdk[/\\](?:core[/\\]dist[/\\]components[/\\]resizable[/\\]|react[/\\]dist[/\\]resizable\.))/u,
  },
  sqlGrammar: {
    chunks: "async",
    name: "sql-grammar",
    priority: 32,
    reuseExistingChunk: true,
    test: /[/\\]node_modules[/\\](?:@codemirror[/\\]lang-sql|@lezer)[/\\]/u,
  },
  sqlFormatter: {
    chunks: "async",
    name: "sql-formatter",
    priority: 31,
    reuseExistingChunk: true,
    test: /[/\\]node_modules[/\\](?:sql-formatter|nearley|moo|discontinuous-range|randexp|ret|railroad-diagrams)[/\\]/u,
  },
  sqlHighlighter: {
    chunks: "async",
    name: "sql-highlighter",
    priority: 30,
    reuseExistingChunk: true,
    test: /[/\\]node_modules[/\\](?:@shikijs|shiki|oniguruma-parser|oniguruma-to-es)[/\\]/u,
  },
  uiVendor: {
    chunks: "async",
    minChunks: 2,
    name: "ui-vendor",
    priority: 10,
    reuseExistingChunk: true,
    test: /[/\\]node_modules[/\\](?:@base-ui|@ui-sdk|lucide-react)[/\\]/u,
  },
} satisfies NonNullable<SplitChunksConfig["cacheGroups"]>;

const managedChunkGroupNames = Object.keys(managedChunkCacheGroups);

const managedSplitChunksConfig = {
  cacheGroups: managedChunkCacheGroups,
  chunks: "all",
  enforceSizeThreshold: ENFORCED_SPLIT_SIZE_KIB * KIB,
  hidePathInfo: true,
  maxAsyncRequests: MAX_ASYNC_CHUNK_REQUESTS,
  maxInitialRequests: MAX_INITIAL_CHUNK_REQUESTS,
  minRemainingSize: 0,
  minSize: MIN_SPLIT_SIZE_KIB * KIB,
  preset: "default",
} satisfies SplitChunksConfig;

const productionOptimizationOverrides = {
  chunkIds: "compact-hashed",
  mangleExports: "size",
  moduleIds: "compact-hashed",
} satisfies Rspack.Configuration["optimization"];

interface BuildCacheDigestInput {
  env: Record<string, string | undefined>;
  rsdoctorEnabled: boolean;
}

interface PreconnectOriginInput {
  apiBaseUrl?: string | undefined;
  isProduction: boolean;
}

const httpOrigin = (rawValue: string | undefined) => {
  const trimmedValue = rawValue?.trim();

  if (!isNonEmptyString(trimmedValue)) {
    return null;
  }

  try {
    const url = new URL(trimmedValue);

    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.origin;
    }
  } catch {
    return null;
  }

  return null;
};

const createBuildCacheDigest = ({
  env,
  rsdoctorEnabled,
}: BuildCacheDigestInput) => {
  const { NODE_ENV: nodeEnv } = env;

  return [
    JSON.stringify(
      Object.fromEntries(
        Object.entries(env)
          .filter(
            ([key, value]) =>
              key.startsWith("PUBLIC_") && typeof value === "string"
          )
          .toSorted(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey))
      )
    ),
    nodeEnv ?? "",
    `rsdoctor:${String(rsdoctorEnabled)}`,
  ];
};

const createPreconnectOrigins = ({
  apiBaseUrl,
  isProduction,
}: PreconnectOriginInput) => {
  if (!isProduction) {
    return [];
  }

  const origins = [httpOrigin(apiBaseUrl)].filter(
    (origin): origin is string => typeof origin === "string"
  );

  return [...new Set(origins)];
};

const getManagedChunkGroupNames = () => [...managedChunkGroupNames];

export {
  createBuildCacheDigest,
  createPreconnectOrigins,
  getManagedChunkGroupNames,
  managedSplitChunksConfig,
  productionOptimizationOverrides,
};
