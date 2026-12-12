import { availableParallelism } from "node:os";
import path from "node:path";
import { pluginReact } from "@rsbuild/plugin-react";
import type { RstestConfig } from "@rstest/core";

const MAX_BROWSER_WORKERS = 4;

export const RSTEST_TIMEOUTS = {
  browser: 10_000,
  integration: 5000,
  unit: 3000,
} as const;

export const RSTEST_SLOW_TEST_THRESHOLDS = {
  browser: 250,
  integration: 100,
  unit: 50,
} as const;

export const RSTEST_PROJECT_NAMES = {
  browser: "browser-rstest",
  integration: "integration",
  unit: "unit",
} as const;

export function createQuerylaneRstestBuildConfig() {
  return {
    performance: {
      buildCache: true,
    },
    plugins: [pluginReact({ reactCompiler: false })],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
      },
    },
  };
}

export const RSTEST_BROWSER_POOL = {
  maxWorkers: Math.min(
    MAX_BROWSER_WORKERS,
    Math.max(1, availableParallelism() - 1)
  ),
} satisfies NonNullable<RstestConfig["pool"]>;

export const RSTEST_DOM_POOL = {
  execArgv: ["--no-experimental-webstorage"],
  maxWorkers: 4,
  type: "vmThreads",
} satisfies NonNullable<RstestConfig["pool"]>;

export function createQuerylaneRstestDomConfig() {
  return {
    ...createQuerylaneRstestBuildConfig(),
    pool: RSTEST_DOM_POOL,
    setupFiles: ["./rstest.setup.ts"],
    testEnvironment: {
      name: "happy-dom" as const,
      prebundle: true,
    },
  };
}
