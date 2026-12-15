import { AxeBuilder } from "@axe-core/playwright";
import { test as base, expect as playwrightExpect } from "playwright/test";
import { installRpcFixture } from "./rpc-network.test-utils";

interface Fixtures {
  checkAccessibility: () => Promise<void>;
  rpcFixture: undefined;
}

const expect = playwrightExpect;

const test = base.extend<Fixtures>({
  checkAccessibility: async ({ page }, provideFixture, testInfo) => {
    await provideFixture(async () => {
      const results = await new AxeBuilder({ page })
        .withTags([
          "wcag2a",
          "wcag2aa",
          "wcag21a",
          "wcag21aa",
          "wcag22aa",
          "best-practice",
        ])
        .analyze();

      await testInfo.attach("accessibility-scan", {
        body: JSON.stringify(results, null, 2),
        contentType: "application/json",
      });

      expect(results.violations).toEqual([]);
    });
  },
  rpcFixture: [
    async ({ page }, provideFixture) => {
      const dispose = await installRpcFixture(page);

      try {
        await provideFixture(undefined);
      } finally {
        await dispose();
      }
    },
    { auto: true },
  ],
});

export { expect, test };
