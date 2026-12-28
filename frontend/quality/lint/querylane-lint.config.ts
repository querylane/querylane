import { noManualMemoization } from "./no-manual-memoization.ts";
import { noRstestDoubles, noRunnerOverrides } from "./runner-controls.ts";
import { testBoundaries } from "./test-boundaries.ts";
import { webFirstFixtureAssertions } from "./web-first-assertions.ts";

export default {
  meta: { name: "querylane" },
  rules: {
    "no-manual-memoization": noManualMemoization,
    "no-rstest-doubles": noRstestDoubles,
    "no-runner-overrides": noRunnerOverrides,
    "test-boundaries": testBoundaries,
    "web-first-fixture-assertions": webFirstFixtureAssertions,
  },
};
