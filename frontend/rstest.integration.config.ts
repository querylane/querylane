import { defineInlineProject, type RstestConfig } from "@rstest/core";
import {
  createQuerylaneRstestBuildConfig,
  createQuerylaneRstestDomConfig,
  RSTEST_DOM_POOL,
  RSTEST_PROJECT_NAMES,
  RSTEST_SLOW_TEST_THRESHOLDS,
  RSTEST_TIMEOUTS,
} from "./rstest.shared";
import { integrationTests } from "./scripts/test-patterns";

const rpcSetup = "./scripts/test-support/connect.test-utils.ts";
const integrationConfig = {
  clearMocks: true,
  env: { PUBLIC_API_BASE_URL: "" },
  passWithNoTests: false,
  slowTestThreshold: RSTEST_SLOW_TEST_THRESHOLDS.integration,
  source: {
    define: {
      "import.meta.env.PUBLIC_API_BASE_URL":
        'process.env["PUBLIC_API_BASE_URL"]',
    },
  },
  testTimeout: RSTEST_TIMEOUTS.integration,
} satisfies RstestConfig;

const nodeTests = [
  "src/lib/transport.integration.test.ts",
  "src/stores/setup-store.integration.test.ts",
  "src/theme-provider.ssr.integration.test.tsx",
];

const domConfig = createQuerylaneRstestDomConfig();

export default {
  name: RSTEST_PROJECT_NAMES.integration,
  pool: RSTEST_DOM_POOL,
  projects: [
    defineInlineProject({
      ...domConfig,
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
