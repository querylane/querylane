import fs, {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { createRsbuild, loadConfig } from "@rsbuild/core";
import { pluginReact } from "@rsbuild/plugin-react";
import { describe, expect, rs, test } from "@rstest/core";
import {
  normalReactOutputContract,
  resolveIsolatedRoot,
  resolveReactPerformanceMode,
} from "./react-performance-mode";

describe("resolveReactPerformanceMode", () => {
  test("enables React Scan only when explicitly requested", () => {
    expect(
      resolveReactPerformanceMode({
        env: { QUERYLANE_REACT_SCAN: "1" },
        isProduction: false,
      })
    ).toMatchObject({ reactScanEnabled: true });
  });

  test("rejects React Scan in production builds", () => {
    expect(() =>
      resolveReactPerformanceMode({
        env: { QUERYLANE_REACT_SCAN: "1" },
        isProduction: true,
      })
    ).toThrow("React Scan is local-development tooling");
  });

  test("rejects unsupported compiler modes", () => {
    expect(() =>
      resolveReactPerformanceMode({
        env: { QUERYLANE_REACT_COMPILER_MODE: "all" },
        isProduction: false,
      })
    ).toThrow('QUERYLANE_REACT_COMPILER_MODE must be "annotation" or "infer"');
  });
});

test("profiling requires explicit production-only isolated output and cache", () => {
  const env = {
    QUERYLANE_REACT_PROFILE: "1",
    QUERYLANE_REACT_PROFILE_ROOT: "/tmp/q14-build",
    QUERYLANE_REACT_PROFILE_REVISION: "a".repeat(40),
    QUERYLANE_REACT_PROFILE_SOURCE_DIGEST: "b".repeat(64),
    QUERYLANE_REACT_PROFILE_CONFIG_DIGEST: "c".repeat(64),
  };
  expect(
    resolveReactPerformanceMode({ env, isProduction: true })
  ).toMatchObject({
    profile: {
      root: "/tmp/q14-build",
      output: "/tmp/q14-build/dist",
      cache: "/tmp/q14-build/cache",
    },
    buildCacheKey: "react-compiler-infer:react-profile-v1",
  });
  expect(() =>
    resolveReactPerformanceMode({
      env: { QUERYLANE_REACT_PROFILE: "1" },
      isProduction: true,
    })
  ).toThrow();
  expect(() =>
    resolveReactPerformanceMode({ env, isProduction: false })
  ).toThrow();
  expect(() =>
    resolveReactPerformanceMode({
      env: { ...env, QUERYLANE_VISUAL_HARNESS: "1" },
      isProduction: true,
    })
  ).toThrow();
  expect(() =>
    resolveReactPerformanceMode({
      env: { ...env, QUERYLANE_REACT_PROFILE_ROOT: process.cwd() },
      isProduction: true,
    })
  ).toThrow();
  expect(() =>
    resolveReactPerformanceMode({
      env: { ...env, RSDOCTOR: "1" },
      isProduction: true,
    })
  ).toThrow("cannot share diagnostic or harness outputs");
  expect(() =>
    resolveReactPerformanceMode({
      env: { ...env, QUERYLANE_REACT_PROFILE_REVISION: "not-a-sha" },
      isProduction: true,
    })
  ).toThrow("identified revision");
  expect(() =>
    resolveReactPerformanceMode({
      env: { ...env, QUERYLANE_REACT_PROFILE_SOURCE_DIGEST: "short" },
      isProduction: true,
    })
  ).toThrow("identified revision");
  expect(() =>
    resolveReactPerformanceMode({
      env: { ...env, QUERYLANE_REACT_PROFILE_CONFIG_DIGEST: "short" },
      isProduction: true,
    })
  ).toThrow("identified revision");
});

test("ordinary production keeps its compiler/cache mode and no profiler", () => {
  expect(
    resolveReactPerformanceMode({ env: {}, isProduction: true })
  ).toMatchObject({
    buildCacheKey: "react-compiler-infer",
    profile: undefined,
  });
});

test("profiling normalizes isolated roots and rejects disguised filesystem roots", () => {
  const env = {
    QUERYLANE_REACT_PROFILE: "1",
    QUERYLANE_REACT_PROFILE_ROOT: "/tmp/../",
    QUERYLANE_REACT_PROFILE_REVISION: "a".repeat(40),
    QUERYLANE_REACT_PROFILE_SOURCE_DIGEST: "b".repeat(64),
    QUERYLANE_REACT_PROFILE_CONFIG_DIGEST: "c".repeat(64),
  };
  expect(() =>
    resolveReactPerformanceMode({ env, isProduction: true })
  ).toThrow("absolute output root outside frontend");
  expect(
    resolveReactPerformanceMode({
      env: {
        ...env,
        QUERYLANE_REACT_PROFILE_ROOT: "/tmp/ignored/../q14-build",
      },
      isProduction: true,
    }).profile
  ).toMatchObject({
    root: "/tmp/q14-build",
    output: "/tmp/q14-build/dist",
    cache: "/tmp/q14-build/cache",
  });
});

test("normal output rejects seeded diagnostic modules without excluding regular React or checkout paths", async () => {
  const { assertNormalReactModules } = await import("./react-performance-mode");
  expect(() => {
    assertNormalReactModules([
      "/node_modules/react-dom/cjs/react-dom-client.production.js",
      "/src/lib/render-root.tsx",
      "/home/u/react-profile-fix/frontend/node_modules/react/index.js",
      "/home/u/react-profile-fix/frontend/src/lib/render-root.tsx",
    ]);
  }).not.toThrow();
  for (const module of [
    "/node_modules/react-dom/cjs/react-dom-profiling.profiling.js",
    "/node_modules/scheduler/tracing-profiling.js",
    "/node_modules/react-scan/dist/index.js",
    "/src/lib/react-profile-root.tsx",
    "/src/lib/react-profile-recorder.ts",
    "/src/react-profile-main.tsx",
  ]) {
    expect(() => {
      assertNormalReactModules([module]);
    }).toThrow("Diagnostic React module");
  }
});

test("isolated output boundaries allow sibling prefixes and reject traversal and symlinks into frontend", () => {
  const frontend = path.resolve(import.meta.dirname, "..");
  const sibling = `${frontend}-profile-evidence`;
  const traversal = path.join("/tmp", "..", frontend, "dist");
  expect(resolveIsolatedRoot(sibling)).toBe(sibling);
  expect(resolveIsolatedRoot(traversal)).toBeUndefined();

  const scratch = mkdtempSync(path.join(tmpdir(), "react-profile-symlink-"));
  try {
    const rootLink = path.join(scratch, "root-link");
    symlinkSync(frontend, rootLink);
    expect(resolveIsolatedRoot(rootLink)).toBeUndefined();

    const nestedRoot = path.join(scratch, "outer");
    mkdirSync(nestedRoot);
    symlinkSync(frontend, path.join(nestedRoot, "dist"));
    expect(resolveIsolatedRoot(nestedRoot)).toBeUndefined();

    const descendantRoot = path.join(scratch, "descendant-outer");
    const targetDir = path.join(scratch, "ordinary-target");
    mkdirSync(targetDir);
    mkdirSync(path.join(descendantRoot, "dist", "static"), { recursive: true });
    symlinkSync(targetDir, path.join(descendantRoot, "dist", "static", "js"));
    expect(resolveIsolatedRoot(descendantRoot)).toBeUndefined();
    expect(() =>
      resolveReactPerformanceMode({
        env: {
          QUERYLANE_REACT_PROFILE: "1",
          QUERYLANE_REACT_PROFILE_ROOT: descendantRoot,
          QUERYLANE_REACT_PROFILE_REVISION: "a".repeat(40),
          QUERYLANE_REACT_PROFILE_SOURCE_DIGEST: "b".repeat(64),
          QUERYLANE_REACT_PROFILE_CONFIG_DIGEST: "c".repeat(64),
        },
        isProduction: true,
      })
    ).toThrow("absolute output root outside frontend");
    expect(readdirSync(targetDir)).toEqual([]);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

const FRONTEND_DIR = path.resolve(import.meta.dirname, "..");
const CANONICAL_FRONTEND_DIR = fs.realpathSync.native(FRONTEND_DIR);
const ALT_CASE_FRONTEND_DIR = path.join(
  path.dirname(FRONTEND_DIR),
  `${path.basename(FRONTEND_DIR).slice(0, 1).toUpperCase()}${path.basename(FRONTEND_DIR).slice(1)}`
);
const HAS_CASE_INSENSITIVE_FRONTEND_FS =
  existsSync(ALT_CASE_FRONTEND_DIR) &&
  statSync(ALT_CASE_FRONTEND_DIR).ino === statSync(CANONICAL_FRONTEND_DIR).ino;

test("isolated output boundaries canonicalize paths using native realpath", () => {
  const nativeRealpathSpy = rs.spyOn(fs.realpathSync, "native");
  try {
    expect(resolveIsolatedRoot(`${FRONTEND_DIR}-profile-evidence`)).toBe(
      `${FRONTEND_DIR}-profile-evidence`
    );
    expect(nativeRealpathSpy).toHaveBeenCalled();
  } finally {
    nativeRealpathSpy.mockRestore();
  }
});

test.runIf(HAS_CASE_INSENSITIVE_FRONTEND_FS)(
  "isolated output boundaries reject alternate-case frontend paths on case-insensitive filesystems",
  async () => {
    expect(resolveIsolatedRoot(ALT_CASE_FRONTEND_DIR)).toBeUndefined();
    expect(
      resolveIsolatedRoot(path.join(ALT_CASE_FRONTEND_DIR, "dist"))
    ).toBeUndefined();

    rs.stubEnv("NODE_ENV", "production");
    rs.stubEnv("QUERYLANE_REACT_PROFILE", "1");
    rs.stubEnv("QUERYLANE_REACT_PROFILE_ROOT", ALT_CASE_FRONTEND_DIR);
    rs.stubEnv("QUERYLANE_REACT_PROFILE_REVISION", "a".repeat(40));
    rs.stubEnv("QUERYLANE_REACT_PROFILE_SOURCE_DIGEST", "b".repeat(64));
    rs.stubEnv("QUERYLANE_REACT_PROFILE_CONFIG_DIGEST", "c".repeat(64));
    try {
      await expect(loadConfig({ cwd: FRONTEND_DIR })).rejects.toThrow(
        "absolute output root outside frontend"
      );
    } finally {
      rs.unstubAllEnvs();
    }
  }
);

test("real rsbuild config rejects symlinked profiling dist descendants and enforces normal output contract", async () => {
  const frontend = path.resolve(import.meta.dirname, "..");
  const scratch = mkdtempSync(path.join(tmpdir(), "react-profile-contract-"));
  const targetDir = path.join(scratch, "ordinary-dist-target");
  const badRoot = path.join(scratch, "bad-profile-root");
  mkdirSync(targetDir);
  mkdirSync(path.join(badRoot, "dist", "static"), { recursive: true });
  symlinkSync(targetDir, path.join(badRoot, "dist", "static", "js"));

  rs.stubEnv("NODE_ENV", "production");
  rs.stubEnv("QUERYLANE_REACT_PROFILE", "1");
  rs.stubEnv("QUERYLANE_REACT_PROFILE_ROOT", badRoot);
  rs.stubEnv("QUERYLANE_REACT_PROFILE_REVISION", "a".repeat(40));
  rs.stubEnv("QUERYLANE_REACT_PROFILE_SOURCE_DIGEST", "b".repeat(64));
  rs.stubEnv("QUERYLANE_REACT_PROFILE_CONFIG_DIGEST", "c".repeat(64));
  try {
    await expect(loadConfig({ cwd: frontend })).rejects.toThrow(
      "absolute output root outside frontend"
    );
    expect(readdirSync(targetDir)).toEqual([]);
  } finally {
    rs.unstubAllEnvs();
  }

  try {
    const unguardedBuilder = await createRsbuild({
      cwd: frontend,
      rsbuildConfig: {
        logLevel: "silent",
        mode: "production",
        plugins: [pluginReact()],
        performance: { buildCache: false, printFileSize: false },
        source: { entry: { index: "./src/lib/react-profile-root.tsx" } },
        output: {
          cleanDistPath: false,
          distPath: { root: path.join(scratch, "seeded-unguarded-out") },
        },
      },
    });
    await unguardedBuilder.build();

    const guardedBuilder = await createRsbuild({
      cwd: frontend,
      rsbuildConfig: {
        logLevel: "silent",
        mode: "production",
        plugins: [pluginReact()],
        performance: { buildCache: false, printFileSize: false },
        source: { entry: { index: "./src/lib/react-profile-root.tsx" } },
        output: {
          cleanDistPath: false,
          distPath: { root: path.join(scratch, "seeded-guarded-out") },
        },
        tools: { rspack: { plugins: [normalReactOutputContract] } },
      },
    });
    await expect(guardedBuilder.build()).rejects.toThrow(
      "Diagnostic React module in normal output"
    );
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}, 20_000);

test("real rsbuild production config registers the normal React output contract plugin", async () => {
  const frontend = path.resolve(import.meta.dirname, "..");
  rs.stubEnv("NODE_ENV", "production");
  try {
    const { content } = await loadConfig({ cwd: frontend });
    const builder = await createRsbuild({
      cwd: frontend,
      rsbuildConfig: { ...content, mode: "production" },
    });
    const compiler = await builder.createCompiler();
    try {
      if ("compilers" in compiler) {
        throw new Error("Expected one application compiler");
      }
      expect(
        compiler.options.plugins.some(
          (plugin) =>
            typeof plugin === "object" &&
            plugin !== null &&
            "name" in plugin &&
            plugin["name"] === "normal-react-output-contract"
        )
      ).toBe(true);
    } finally {
      await new Promise<void>((resolve, reject) => {
        compiler.close((error) => {
          if (error === undefined || error === null) {
            resolve();
          } else {
            reject(error);
          }
        });
      });
    }
  } finally {
    rs.unstubAllEnvs();
  }
});
