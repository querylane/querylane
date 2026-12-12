import type { RstestConfig } from "@rstest/core";
import {
  createQuerylaneRstestDomConfig,
  RSTEST_PROJECT_NAMES,
  RSTEST_SLOW_TEST_THRESHOLDS,
  RSTEST_TIMEOUTS,
} from "./rstest.shared";
import { unitTests } from "./scripts/test-patterns";

export default {
  ...createQuerylaneRstestDomConfig(),
  clearMocks: true,
  include: unitTests,
  name: RSTEST_PROJECT_NAMES.unit,
  passWithNoTests: false,
  slowTestThreshold: RSTEST_SLOW_TEST_THRESHOLDS.unit,
  testTimeout: RSTEST_TIMEOUTS.unit,
} satisfies RstestConfig;
