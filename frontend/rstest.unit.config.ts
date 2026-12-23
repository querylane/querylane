import type { RstestConfig } from "@rstest/core";
import { unitTests } from "./quality/testing/test-patterns";
import {
  createQuerylaneRstestDomConfig,
  RSTEST_PROJECT_NAMES,
  RSTEST_SLOW_TEST_THRESHOLDS,
  RSTEST_TIMEOUTS,
} from "./rstest.shared";

export default {
  ...createQuerylaneRstestDomConfig(),
  clearMocks: true,
  include: unitTests,
  name: RSTEST_PROJECT_NAMES.unit,
  passWithNoTests: false,
  slowTestThreshold: RSTEST_SLOW_TEST_THRESHOLDS.unit,
  testTimeout: RSTEST_TIMEOUTS.unit,
} satisfies RstestConfig;
