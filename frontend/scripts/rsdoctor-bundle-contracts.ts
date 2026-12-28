import { defineRule } from "@rsdoctor/core";
import type { SDK } from "@rsdoctor/shared/types";
import type { ReactRenderer } from "../rsbuild.aliases";

// Keep this list limited to intentionally deferred feature dependencies, not
// every vendor package. oniguruma-to-es/parser power Shiki's allowed JS engine.
const HEAVY_PACKAGE =
  /\/node_modules\/(?<capture1>@tanstack\/charts|@xyflow\/[^/]+|d3-[^/]+|react-data-grid|chrono-node|shiki|@shikijs\/[^/]+|oniguruma-to-es|oniguruma-parser)\//u;
const SHIKI_ONIGURUMA =
  /\/node_modules\/(?:@shikijs\/engine-oniguruma\/|shiki\/dist\/(?:engine\/oniguruma\.mjs|wasm\.mjs|onig\.wasm)(?:$|[?#]))/u;
const NATIVE_REACT_CORE = /\/node_modules\/(?:react|react-dom)\//u;
const NATIVE_REACT_FORBIDDEN =
  /\/node_modules\/(?:react|react-dom|scheduler)\//u;
const REDACT_RUNTIME = /\/node_modules\/@tanstack\/redact\//u;
// Representative landing, form, overview, and explorer boundaries. Deliberate
// sentinels: unrelated async vendor chunks cannot satisfy route splitting.
const REQUIRED_ROUTE_SPLITS = [
  "index.tsx",
  "new-instance.tsx",
  "instances/$instanceId/index.tsx",
  "instances/$instanceId/databases/$databaseId/explorer.tsx",
];

function* emittedModules(chunkGraph: SDK.ChunkGraphInstance) {
  for (const chunk of chunkGraph.getChunks()) {
    const pending = [...chunk.getModules()];
    const visited = new Set<SDK.ModuleInstance>();
    while (pending.length > 0) {
      const module = pending.pop();
      if (!module || visited.has(module)) {
        continue;
      }
      visited.add(module);
      yield { chunk, module };
      // Concatenated children have no direct chunks of their own. Traversing
      // from emitted chunks also excludes modules removed by tree-shaking.
      pending.push(...module.getNormalModules());
    }
  }
}

function routeComponentPath(modulePath: string) {
  const [path = "", query] = modulePath.replaceAll("\\", "/").split("?");
  // TanStack encodes grouped split targets with `---` separators.
  const targets = new URLSearchParams(query).get("tsr-split")?.split("---");
  return targets?.includes("component") === true ? path : "";
}

function* initialChunks(chunks: Iterable<SDK.ChunkInstance>) {
  for (const chunk of chunks) {
    if (chunk.initial) {
      yield chunk;
    }
  }
}

function inspectRendererModules(
  chunkGraph: SDK.ChunkGraphInstance,
  renderer: ReactRenderer
) {
  const expected = renderer === "react" ? NATIVE_REACT_CORE : REDACT_RUNTIME;
  const forbidden =
    renderer === "react" ? REDACT_RUNTIME : NATIVE_REACT_FORBIDDEN;
  const unexpected = new Set<string>();
  let foundExpected = false;
  for (const { module } of emittedModules(chunkGraph)) {
    const path = module.path.replaceAll("\\", "/");
    if (expected.test(path)) {
      foundExpected = true;
    }
    if (forbidden.test(path)) {
      unexpected.add(path);
    }
  }
  return { foundExpected, unexpected };
}

export function rendererMatchesBuild(renderer: ReactRenderer) {
  return defineRule(() => ({
    meta: {
      category: "bundle",
      severity: "Error",
      title: "querylane-renderer-matches-build",
    },
    check(context) {
      const { foundExpected, unexpected } = inspectRendererModules(
        context.chunkGraph,
        renderer
      );
      if (!foundExpected) {
        context.report({
          message: `Selected renderer ${renderer} is missing from emitted chunks.`,
        });
      }
      if (unexpected.size > 0) {
        context.report({
          message: `Selected renderer ${renderer} contains the other runtime: ${[...unexpected].join(", ")}. Check all React, JSX, compiler and DOM aliases.`,
        });
      }
    },
  }));
}

export const heavyPackagesStayDeferred = defineRule(() => ({
  meta: {
    category: "bundle",
    severity: "Error",
    title: "querylane-heavy-packages-stay-deferred",
  },
  check(context) {
    const { chunkGraph } = context;
    const reportedPackages = new Set<string>();
    for (const { chunk, module } of emittedModules(chunkGraph)) {
      const packageName = HEAVY_PACKAGE.exec(
        module.path.replaceAll("\\", "/")
      )?.[1];
      if (
        !(
          chunk.initial &&
          typeof packageName === "string" &&
          packageName.length > 0
        )
      ) {
        continue;
      }
      const key = `${chunk.id}:${packageName}`;
      if (reportedPackages.has(key)) {
        continue;
      }
      reportedPackages.add(key);
      context.report({
        message: `Heavy module ${module.path} is in initial chunk ${chunk.id} (${chunk.name}). Keep its feature behind a dynamic import.`,
      });
    }
  },
}));

export const noShikiOniguruma = defineRule(() => ({
  meta: {
    category: "bundle",
    severity: "Error",
    title: "querylane-no-shiki-oniguruma",
  },
  check(context) {
    const { chunkGraph } = context;
    const reported = new Set<string>();
    for (const { chunk, module } of emittedModules(chunkGraph)) {
      const path = module.path.replaceAll("\\", "/");
      if (!SHIKI_ONIGURUMA.test(path) || reported.has(path)) {
        continue;
      }
      reported.add(path);
      context.report({
        message: `Forbidden Shiki Oniguruma/WASM module ${module.path} in chunk ${chunk.id} (${chunk.name}). Use shiki/core with shiki/engine/javascript.`,
      });
    }
  },
}));

export const routesStaySplit = defineRule(() => ({
  meta: {
    category: "bundle",
    severity: "Error",
    title: "querylane-routes-stay-split",
  },
  check(context) {
    const { chunkGraph, root } = context;
    const expected = new Map(
      REQUIRED_ROUTE_SPLITS.map((route) => [
        `${root.replaceAll("\\", "/")}/src/routes/${route}`,
        new Set<SDK.ChunkInstance>(),
      ])
    );
    for (const { chunk, module } of emittedModules(chunkGraph)) {
      expected.get(routeComponentPath(module.path))?.add(chunk);
    }
    for (const [path, chunks] of expected) {
      if (chunks.size === 0) {
        context.report({
          message: `Missing emitted route component split ${path}. Check TanStack Router autoCodeSplitting and component exports.`,
        });
      }
      for (const chunk of initialChunks(chunks)) {
        context.report({
          message: `Route component split ${path} is in initial chunk ${chunk.id} (${chunk.name}). Keep route components behind their lazy boundary.`,
        });
      }
    }
  },
}));

export function bundleContractRules(renderer: ReactRenderer) {
  return [
    heavyPackagesStayDeferred,
    routesStaySplit,
    noShikiOniguruma,
    rendererMatchesBuild(renderer),
  ];
}
