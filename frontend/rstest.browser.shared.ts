import { pluginTailwindcss } from "@rsbuild/plugin-tailwindcss";
import type { RstestConfig } from "@rstest/core";
import {
  createQuerylaneRstestBuildConfig,
  RSTEST_BROWSER_POOL,
  RSTEST_PROJECT_NAMES,
  RSTEST_SLOW_TEST_THRESHOLDS,
  RSTEST_TIMEOUTS,
} from "./rstest.shared";
import { browserTests } from "./scripts/test-patterns";

type BrowserTheme = "dark" | "light";

export function createRstestBrowserConfig(browserTheme: BrowserTheme) {
  const buildConfig = createQuerylaneRstestBuildConfig();

  return {
    ...buildConfig,
    browser: {
      enabled: true,
      headless: true,
      instances: [{ browserName: "chromium" }],
      provider: "playwright",
      providerOptions: {
        context: {
          colorScheme: browserTheme,
          reducedMotion: "reduce",
        },
      },
      viewport: { height: 1000, width: 1280 },
    },
    clearMocks: true,
    env: { PUBLIC_TEST_BROWSER_THEME: browserTheme },
    include: browserTests,
    name: `${RSTEST_PROJECT_NAMES.browser}-${browserTheme}`,
    passWithNoTests: false,
    plugins: [...buildConfig.plugins, pluginTailwindcss()],
    pool: RSTEST_BROWSER_POOL,
    setupFiles: ["./rstest.browser.setup.ts"],
    slowTestThreshold: RSTEST_SLOW_TEST_THRESHOLDS.browser,
    testTimeout: RSTEST_TIMEOUTS.browser,
  } satisfies RstestConfig;
}
