export const unitTests = [
  "quality/**/*.unit.test.{ts,tsx}",
  "src/**/*.unit.test.{ts,tsx}",
];

export const integrationTests = ["src/**/*.integration.test.{ts,tsx}"];
export const browserTests = ["src/**/*.browser.test.{ts,tsx}"];
export const playwrightTests = "**/*.e2e.test.ts";

export const playwrightDirectories = {
  journeys: "journeys",
  visual: "visual",
  docs: "docs",
};

export const collectedTests = [
  ...unitTests,
  ...integrationTests,
  ...browserTests,
  ...Object.values(playwrightDirectories).map(
    (directory) => `e2e/${directory}/${playwrightTests}`
  ),
];
