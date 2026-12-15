import { noManualMemoization } from "./no-manual-memoization.ts";
import { noRstestDoubles, noRunnerOverrides } from "./runner-controls.ts";
import { testBoundaries } from "./test-boundaries.ts";

export default {
  meta: { name: "querylane" },
  rules: {
    "no-manual-memoization": noManualMemoization,
    "no-rstest-doubles": noRstestDoubles,
    "no-runner-overrides": noRunnerOverrides,
    "test-boundaries": testBoundaries,
  },
};
