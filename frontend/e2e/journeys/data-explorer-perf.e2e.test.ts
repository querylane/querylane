import { gzipSync } from "node:zlib";
import type { Page, Request, Response } from "playwright/test";
import { EXPLORER_MEASUREMENT } from "../../quality/performance/perf-budgets";
import { expect, test } from "./browser.test-utils";
import { mockDataExplorerApp } from "./data-explorer.fixture";
import { mockOverviewSupportData } from "./querylane-rpc.fixture";

const DATABASE_OVERVIEW_URL = "/instances/production/databases/appdb";
const ORDERS_URL = `${DATABASE_OVERVIEW_URL}/explorer?schema=public&category=tables&name=orders`;
const ORDERS_HEADING = /public\.orders/u;

const DATA_EXPLORER_URL_RE =
  /\/instances\/production\/databases\/appdb\/explorer/u;

const isScriptOrStyleResponse = (response: Response) => {
  if (!response.ok()) {
    return false;
  }

  const { pathname } = new URL(response.url());

  return pathname.endsWith(".js") || pathname.endsWith(".css");
};

const isAsset = (request: Request) =>
  request.resourceType() === "script" ||
  request.resourceType() === "stylesheet";

const createAssetPayloadRecorder = (page: Page) => {
  const pending = new Set<Request>();
  let idle: PromiseWithResolvers<void> | undefined;
  const assets: Response[] = [];
  const failures: string[] = [];
  let recording = false;

  const handleRequest = (request: Request) => {
    if (isAsset(request)) {
      idle ??= Promise.withResolvers();

      pending.add(request);
    }
  };

  const handleFinished = (request: Request) => {
    if (pending.delete(request) && pending.size === 0) {
      idle?.resolve();

      idle = undefined;
    }
  };

  const handleFailed = (request: Request) => {
    if (pending.has(request)) {
      failures.push(`Asset request failed: ${request.url()}`);

      handleFinished(request);
    }
  };

  const handleResponse = (response: Response) => {
    if (!(recording && isScriptOrStyleResponse(response))) {
      return;
    }

    assets.push(response);
  };

  page.on("request", handleRequest);

  page.on("requestfinished", handleFinished);

  page.on("requestfailed", handleFailed);

  page.on("response", handleResponse);

  const drain = async () => {
    if (idle) {
      await idle.promise;
    }

    if (failures.length > 0) {
      throw new AggregateError(failures, "Asset payload measurement failed");
    }

    const bodies = await Promise.all(
      assets.map(async (response) => await response.body())
    );

    return bodies.reduce((total, body) => total + gzipSync(body).byteLength, 0);
  };

  return {
    drain,
    start() {
      recording = true;
    },
    async stop() {
      try {
        return await drain();
      } finally {
        recording = false;

        page.off("request", handleRequest);

        page.off("requestfinished", handleFinished);

        page.off("requestfailed", handleFailed);

        page.off("response", handleResponse);
      }
    },
  };
};

test.use({
  trace: {
    mode: "on",
    screenshots: true,
    snapshots: { dom: true, aria: false, screen: false },
  },
});

test.beforeEach(async ({ page }) => {
  await mockOverviewSupportData(page);
});

test(
  "perf: direct orders link shows the first row within budget",
  {
    lock: "-exclusive-",
    tag: ["@perf", "@explorer-budget", "@feat:data-explorer"],
  },
  async ({ page }, testInfo) => {
    await mockDataExplorerApp(page);

    const startedAt = performance.now();

    await page.goto(ORDERS_URL);

    await expect(
      page.getByRole("heading", { name: ORDERS_HEADING })
    ).toBeVisible();

    await expect(
      page.getByText("ada@example.com", { exact: true })
    ).toBeVisible();

    const directReadyMs = performance.now() - startedAt;

    await testInfo.attach(EXPLORER_MEASUREMENT, {
      body: JSON.stringify({ directReadyMs }),
      contentType: "application/json",
    });
  }
);

test(
  "perf: database overview opens Data Explorer within payload and latency budgets",
  {
    lock: "-exclusive-",
    tag: ["@perf", "@explorer-budget", "@feat:data-explorer"],
  },
  async ({ page }, testInfo) => {
    await mockDataExplorerApp(page);

    const recorder = createAssetPayloadRecorder(page);

    await page.goto(DATABASE_OVERVIEW_URL);

    await expect(page.getByRole("heading", { name: "appdb" })).toBeVisible();

    await expect(page.getByRole("link", { name: "orders" })).toBeVisible();

    await recorder.drain();

    recorder.start();

    const startedAt = performance.now();

    await page
      .getByRole("link", { name: "Data explorer", exact: true })
      .click();

    await Promise.all([
      expect(page).toHaveURL(DATA_EXPLORER_URL_RE),
      expect(page.getByRole("heading", { name: "public" })).toBeVisible(),
    ]);

    const readyMs = performance.now() - startedAt;

    const payloadGzipBytes = await recorder.stop();

    await testInfo.attach(EXPLORER_MEASUREMENT, {
      body: JSON.stringify({ readyMs, payloadGzipBytes }),
      contentType: "application/json",
    });
  }
);
