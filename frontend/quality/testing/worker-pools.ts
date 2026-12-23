import { availableParallelism } from "node:os";
import type { RstestConfig } from "@rstest/core";

const MAX_BROWSER_WORKERS = 4;

const RSTEST_BROWSER_POOL = {
  maxWorkers: Math.min(
    MAX_BROWSER_WORKERS,
    Math.max(1, availableParallelism() - 1)
  ),
} satisfies NonNullable<RstestConfig["pool"]>;

const RSTEST_DOM_POOL = {
  execArgv: ["--no-experimental-webstorage"],
  maxWorkers: 4,
  type: "vmThreads",
} satisfies NonNullable<RstestConfig["pool"]>;

export { RSTEST_BROWSER_POOL, RSTEST_DOM_POOL };
