import type { PlaywrightTestConfig } from "playwright/test";

const CI_REPORTERS = [
  ["failures"],
  ["github", { omitTags: true }],
  [
    "html",
    {
      mergeFiles: true,
      onlyFailures: true,
      open: "never",
      outputFolder: "../playwright-report",
    },
  ],
  ["json", { outputFile: "../test-results/results.json" }],
] satisfies PlaywrightTestConfig["reporter"];

export { CI_REPORTERS };
