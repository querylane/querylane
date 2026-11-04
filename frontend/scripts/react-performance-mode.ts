import fs from "node:fs";
import path from "node:path";
import type { Rspack } from "@rsbuild/core";

type ReactCompilerMode = "annotation" | "infer";
interface ResolveReactPerformanceModeOptions {
  env: Readonly<Record<string, string | undefined>>;
  isProduction: boolean;
}
interface ReactPerformanceMode {
  buildCacheKey: string;
  compiler: {
    compilationMode: ReactCompilerMode;
    panicThreshold: "none";
    target: "19";
  };
  profile:
    | {
        root: string;
        output: string;
        cache: string;
        identity: {
          revision: string;
          sourceDigest: string;
          configDigest: string;
        };
      }
    | undefined;
  reactScanEnabled: boolean;
}
function resolveCompilerMode(value: string | undefined): ReactCompilerMode {
  const mode = (value ?? "") || "infer";
  if (mode === "annotation" || mode === "infer") {
    return mode;
  }
  throw new Error(
    'QUERYLANE_REACT_COMPILER_MODE must be "annotation" or "infer"'
  );
}
const FRONTEND_ROOT = path.resolve(import.meta.dirname, "..");

function resolveExistingRealpath(targetPath: string): string {
  const normalized = path.resolve(targetPath);
  const tail: string[] = [];
  let current = normalized;
  while (!fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) {
      return normalized;
    }
    tail.unshift(path.basename(current));
    current = parent;
  }
  return path.join(fs.realpathSync.native(current), ...tail);
}

function isOutsideFrontend(targetPath: string, realFrontend: string): boolean {
  const resolved = resolveExistingRealpath(targetPath);
  if (resolved === path.parse(resolved).root) {
    return false;
  }
  return path.relative(realFrontend, resolved).startsWith(`..${path.sep}`);
}

function hasSymlinkDescendant(targetPath: string): boolean {
  if (!fs.existsSync(targetPath)) {
    return false;
  }
  const stat = fs.lstatSync(targetPath);
  if (stat.isSymbolicLink()) {
    return true;
  }
  if (!stat.isDirectory()) {
    return false;
  }
  const entries = fs.readdirSync(targetPath, { withFileTypes: true });
  for (const entry of entries) {
    const entryPath = path.join(targetPath, entry.name);
    if (entry.isSymbolicLink()) {
      return true;
    }
    if (entry.isDirectory() && hasSymlinkDescendant(entryPath)) {
      return true;
    }
  }
  return false;
}

function resolveIsolatedRoot(root: string | undefined): string | undefined {
  if (root === undefined || root.length === 0 || !path.isAbsolute(root)) {
    return undefined;
  }
  const normalized = path.resolve(root);
  if (normalized === path.parse(normalized).root) {
    return undefined;
  }
  const realFrontend = fs.realpathSync.native(FRONTEND_ROOT);
  const pathsToValidate = [
    normalized,
    path.join(normalized, "dist"),
    path.join(normalized, "cache"),
    path.join(normalized, "comparison.json"),
  ];
  const outputSubtrees = pathsToValidate.slice(1);
  return pathsToValidate.every((candidate) =>
    isOutsideFrontend(candidate, realFrontend)
  ) && outputSubtrees.every((subtree) => !hasSymlinkDescendant(subtree))
    ? normalized
    : undefined;
}
const REVISION = /^[a-f\d]{40}$/u;
const DIGEST = /^[a-f\d]{64}$/u;
function profileIdentity(env: Readonly<Record<string, string | undefined>>) {
  const revision = env["QUERYLANE_REACT_PROFILE_REVISION"] ?? "";
  const sourceDigest = env["QUERYLANE_REACT_PROFILE_SOURCE_DIGEST"] ?? "";
  const configDigest = env["QUERYLANE_REACT_PROFILE_CONFIG_DIGEST"] ?? "";
  if (
    !(
      REVISION.test(revision) &&
      DIGEST.test(sourceDigest) &&
      DIGEST.test(configDigest)
    )
  ) {
    throw new Error(
      "Profiling requires identified revision, source and configuration digests"
    );
  }
  return { revision, sourceDigest, configDigest };
}
function resolveProfile({
  env,
  isProduction,
}: ResolveReactPerformanceModeOptions): ReactPerformanceMode["profile"] {
  const requested = env["QUERYLANE_REACT_PROFILE"];
  if (requested !== undefined && requested !== "0" && requested !== "1") {
    throw new Error("QUERYLANE_REACT_PROFILE must be 0 or 1");
  }
  if (requested !== "1") {
    return undefined;
  }
  const root = resolveIsolatedRoot(env["QUERYLANE_REACT_PROFILE_ROOT"]);
  if (!(isProduction && root !== undefined)) {
    throw new Error(
      "React profiling requires production mode and an absolute output root outside frontend"
    );
  }
  if (
    [env["QUERYLANE_REACT_SCAN"], env["QUERYLANE_VISUAL_HARNESS"]].includes(
      "1"
    ) ||
    Boolean(env["RSDOCTOR"])
  ) {
    throw new Error(
      "React profiling cannot share diagnostic or harness outputs"
    );
  }
  return {
    identity: profileIdentity(env),
    root,
    output: path.join(root, "dist"),
    cache: path.join(root, "cache"),
  };
}
function resolveReactPerformanceMode({
  env,
  isProduction,
}: ResolveReactPerformanceModeOptions): ReactPerformanceMode {
  const compilerMode = resolveCompilerMode(
    env["QUERYLANE_REACT_COMPILER_MODE"]
  );
  const reactScanEnabled = env["QUERYLANE_REACT_SCAN"] === "1";
  if (reactScanEnabled && isProduction) {
    throw new Error(
      "React Scan is local-development tooling and cannot be included in a production build"
    );
  }
  const profile = resolveProfile({ env, isProduction });
  return {
    profile,
    buildCacheKey: `react-compiler-${compilerMode}${profile ? ":react-profile-v1" : ""}`,
    compiler: {
      compilationMode: compilerMode,
      panicThreshold: "none",
      target: "19",
    },
    reactScanEnabled,
  };
}
const DIAGNOSTIC_NODE_MODULE =
  /(?:^|\/)node_modules\/(?:react-dom\/(?:cjs\/)?react-dom(?:-client)?[.-]profiling|react-dom\/profiling|scheduler\/tracing-profiling|react-scan\/)/u;
const DIAGNOSTIC_APP_MODULE = /^src\/(?:.*\/)?react-profile-[^/]+$/u;
const LEADING_SLASHES = /^\/+/u;

function normalizeModuleRelativePath(
  identifier: string,
  frontendRoot: string
): string {
  const withoutLoaders = identifier.split("!").at(-1) ?? identifier;
  const withoutQuery = withoutLoaders.split("?")[0] ?? withoutLoaders;
  const normalized = withoutQuery.replaceAll("\\", "/");
  const normalizedRoot = frontendRoot.replaceAll("\\", "/");
  if (normalized.startsWith(`${normalizedRoot}/`)) {
    return normalized.slice(normalizedRoot.length + 1);
  }
  const nodeModulesIndex = normalized.indexOf("/node_modules/");
  if (nodeModulesIndex !== -1) {
    return normalized.slice(nodeModulesIndex + 1);
  }
  const srcIndex = normalized.indexOf("/src/");
  if (srcIndex !== -1) {
    return normalized.slice(srcIndex + 1);
  }
  return normalized.replace(LEADING_SLASHES, "");
}

// A normal-output contract, independent of diagnostic reports and byte caps.
function assertNormalReactModules(
  identifiers: Iterable<string>,
  frontendRoot = FRONTEND_ROOT
) {
  for (const identifier of identifiers) {
    const relativePath = normalizeModuleRelativePath(identifier, frontendRoot);
    if (
      DIAGNOSTIC_NODE_MODULE.test(relativePath) ||
      DIAGNOSTIC_APP_MODULE.test(relativePath)
    ) {
      throw new Error(
        `Diagnostic React module in normal output: ${identifier}`
      );
    }
  }
}
const normalReactOutputContract = {
  name: "normal-react-output-contract",
  apply(compiler: Rspack.Compiler) {
    compiler.hooks.compilation.tap(
      "normal-react-output-contract",
      (compilation) => {
        compilation.hooks.finishModules.tap(
          "normal-react-output-contract",
          (modules) => {
            assertNormalReactModules(
              Array.from(modules, (module) =>
                "resource" in module && typeof module.resource === "string"
                  ? module.resource
                  : module.identifier()
              )
            );
          }
        );
      }
    );
  },
};

export {
  assertNormalReactModules,
  normalReactOutputContract,
  resolveIsolatedRoot,
  resolveReactPerformanceMode,
};
