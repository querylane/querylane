import { unlink } from "node:fs/promises";
import { AxeBuilder } from "@axe-core/playwright";
import { test as base, expect as playwrightExpect } from "playwright/test";
import { e2eEnv } from "../env";
import { installRpcFixture } from "./rpc-network.test-utils";

interface Fixtures {
  checkAccessibility: () => Promise<void>;
  mp4: undefined;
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
  mp4: [
    async ({ browserName, page }, provideFixture, testInfo) => {
      if (browserName !== "chromium") {
        await provideFixture(undefined);

        return;
      }

      const path = testInfo.outputPath("video.mp4");
      const size = page.viewportSize();

      await page.screencast.start({ path, ...(size && { size }) });

      try {
        await provideFixture(undefined);
      } finally {
        await page.screencast.stop();

        await testInfo.attach("video", { contentType: "video/mp4", path });

        await unlink(path);
      }
    },
    { auto: e2eEnv.QUERYLANE_E2E_RECORD_MP4 },
  ],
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
