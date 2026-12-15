import nodePath from "node:path";
import type { RstestConfig } from "@rstest/core";
import { defineInlineProject } from "@rstest/core";
import { integrationTests } from "./quality/testing/test-patterns";
import { RSTEST_DOM_POOL } from "./quality/testing/worker-pools";
import {
  createQuerylaneRstestBuildConfig,
  createQuerylaneRstestDomConfig,
  RSTEST_PROJECT_NAMES,
  RSTEST_SLOW_TEST_THRESHOLDS,
  RSTEST_TIMEOUTS,
} from "./rstest.shared";

const rpcSetup = "./quality/testing/connect.test-utils.ts";

const integrationConfig = {
  clearMocks: true,
  passWithNoTests: false,
  slowTestThreshold: RSTEST_SLOW_TEST_THRESHOLDS.integration,
  tools: {
    rspack(config, { rspack }) {
      config.plugins ??= [];

      config.plugins.push(
        new rspack.ProvidePlugin({
          "import.meta.env.PUBLIC_API_BASE_URL": [
            nodePath.resolve(import.meta.dirname, rpcSetup),
            "rpcOrigin",
          ],
        })
      );
    },
  },
  testTimeout: RSTEST_TIMEOUTS.integration,
} satisfies RstestConfig;

const nodeTests = [
  "src/lib/rpc/transport.integration.test.ts",
  "src/stores/setup/store.integration.test.ts",
  "src/theme/provider.ssr.integration.test.tsx",
];

const domConfig = createQuerylaneRstestDomConfig();

export default {
  name: RSTEST_PROJECT_NAMES.integration,
  pool: RSTEST_DOM_POOL,
  projects: [
    defineInlineProject({
      ...domConfig,
      output: { externals: ["react"] },
      ...integrationConfig,
      exclude: nodeTests,
      include: integrationTests,
      name: "integration-dom",
      setupFiles: [rpcSetup, ...domConfig.setupFiles],
    }),
    defineInlineProject({
      ...createQuerylaneRstestBuildConfig(),
      ...integrationConfig,
      include: nodeTests,
      name: "integration-node",
      setupFiles: [rpcSetup, "./rstest.console.setup.ts"],
      testEnvironment: "node",
    }),
  ],
} satisfies RstestConfig;
