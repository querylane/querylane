import type { Page } from "playwright/test";

declare global {
  interface Window {
    querylaneE2eClipboard?: string;
  }
}

// Keep copy assertions inside this disposable page, never the system clipboard.
export async function mockClipboard(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: (value: string) => {
          globalThis.window.querylaneE2eClipboard = value;
          return Promise.resolve();
        },
      },
    });
  });
  return () =>
    page.evaluate(() => globalThis.window.querylaneE2eClipboard ?? "");
}
