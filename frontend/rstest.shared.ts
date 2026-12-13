import path from "node:path";
import { pluginReact } from "@rsbuild/plugin-react";
import { RSTEST_DOM_POOL } from "./quality/testing/worker-pools";

const RSTEST_TIMEOUTS = {
  browser: 10_000,
  integration: 5000,
  unit: 3000,
} as const;

const RSTEST_SLOW_TEST_THRESHOLDS = {
  browser: 250,
  integration: 100,
  unit: 50,
} as const;

const RSTEST_PROJECT_NAMES = {
  browser: "browser-rstest",
  integration: "integration",
  unit: "unit",
} as const;

function createQuerylaneRstestBuildConfig() {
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

function createQuerylaneRstestDomConfig() {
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

export {
  createQuerylaneRstestBuildConfig,
  createQuerylaneRstestDomConfig,
  RSTEST_PROJECT_NAMES,
  RSTEST_SLOW_TEST_THRESHOLDS,
  RSTEST_TIMEOUTS,
};
