import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { Socket } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve as resolvePath } from "node:path";
import process from "node:process";
import { expect, test } from "playwright/test";
import { z } from "zod";
import { collectMemory } from "../../scripts/memory-collector";

const reportAnalysisSchema = z.object({
  analysis: z.object({
    errors: z.array(z.string()),
    status: z.string(),
  }),
});

const OPTIONS = {
  warmupCycles: 1,
  sampleCount: 5,
  cyclesPerSample: 1,
  timeoutMs: 20_000,
};

test("real detached-node/listener retention is detected; removing retention plateaus in the same document", async ({
  page,
}, testInfo) => {
  await page.setContent(
    "<!doctype html><title>Synthetic collector sensitivity</title><main>Synthetic collector sensitivity, not the application</main>"
  );
  const state = await page.evaluateHandle(() => {
    const browserWindow = document.defaultView;
    if (!browserWindow) {
      throw new Error("Browser window unavailable");
    }
    const intervals: number[] = [];
    return {
      roundTrip(retain: boolean) {
        const nodes = Array.from({ length: 128 }, () => {
          const node = document.createElement("div");
          node.textContent = "Detached sensitivity allocation";
          node.addEventListener("memory-control", () =>
            node.toggleAttribute("data-probe")
          );
          document.body.append(node);
          node.remove();
          return node;
        });
        if (retain) {
          intervals.push(
            browserWindow.setInterval(() => {
              for (const node of nodes) {
                node.toggleAttribute("data-tick");
              }
            }, 60_000)
          );
        }
      },
      release() {
        for (const interval of intervals) {
          clearInterval(interval);
        }
        intervals.length = 0;
      },
    };
  });
  try {
    const baseline = await collectMemory(
      page,
      async () => {
        await page.evaluate(() => document.title);
      },
      { ...OPTIONS, sampleCount: 4 }
    );
    expect(baseline.analysis.blocking, JSON.stringify(baseline)).toBe(false);
    const baselineNodes = baseline.analysis.metrics.nodes?.max ?? 0;
    const baselineListeners = baseline.analysis.metrics.listeners?.max ?? 0;

    const retained = await collectMemory(
      page,
      () =>
        state.evaluate((control) => {
          control.roundTrip(true);
        }),
      { ...OPTIONS, control: "retained-dom" }
    );
    await testInfo.attach("retained-control", {
      body: JSON.stringify(retained),
      contentType: "application/json",
    });
    expect(retained.analysis.status, JSON.stringify(retained)).toBe(
      "suspected-growth"
    );
    expect(retained.analysis.metrics.nodes?.delta).toBeGreaterThanOrEqual(512);
    expect(retained.analysis.metrics.listeners?.delta).toBeGreaterThanOrEqual(
      512
    );
    await state.evaluate((control) => {
      control.release();
    });
    const released = await collectMemory(
      page,
      () =>
        state.evaluate((control) => {
          control.roundTrip(false);
        }),
      { ...OPTIONS, control: "released-dom" }
    );
    await testInfo.attach("released-control", {
      body: JSON.stringify(released),
      contentType: "application/json",
    });
    expect(released.analysis.blocking, JSON.stringify(released)).toBe(false);
    expect(released.analysis.metrics.nodes?.spread).toBe(0);
    expect(released.analysis.metrics.listeners?.spread).toBe(0);
    // Counters must return to the pre-seed post-GC baseline (not plateau with leaked nodes/listeners).
    expect(released.analysis.metrics.nodes?.max).toBeLessThanOrEqual(
      baselineNodes + 16
    );
    expect(released.analysis.metrics.listeners?.max).toBeLessThanOrEqual(
      baselineListeners + 16
    );
    expect(released.samples[0]?.documentId).toBe(
      retained.samples[0]?.documentId
    );
    expect(released.samples[0]?.documentId).toBe(
      baseline.samples[0]?.documentId
    );
    const disabled = await collectMemory(
      page,
      () =>
        state.evaluate((control) => {
          control.roundTrip(false);
        }),
      { ...OPTIONS, control: "retained-dom" }
    );
    expect(disabled.analysis.status).toBe("negative-control-failed");
  } finally {
    await state.evaluate((control) => {
      control.release();
    });
    await state.dispose();
  }
});

test("reload invalidates real collection instead of resetting retained resources", async ({
  page,
}) => {
  await page.goto("about:blank");
  const report = await collectMemory(
    page,
    async () => {
      await page.reload();
    },
    OPTIONS
  );
  expect(report.analysis.status).toBe("invalid-collection");
  expect(report.analysis.errors.join(" ")).toContain("Document reloaded");
});

test("runtime and journey failures remain visible", async ({ page }) => {
  const report = await collectMemory(
    page,
    () => Promise.reject(new Error("Semantic readiness failed")),
    OPTIONS
  );
  expect(report.analysis.status).toBe("invalid-collection");
  expect(report.analysis.errors).toContain("Semantic readiness failed");

  await page.setContent("<!doctype html><title>Page error control</title>");
  let injected = false;
  const pageErrorReport = await collectMemory(
    page,
    async () => {
      if (!injected) {
        injected = true;
        const pageErrorSeen = page.waitForEvent("pageerror");
        await page.evaluate(() => {
          setTimeout(() => {
            throw new Error("Async uncaught page crash");
          }, 0);
        });
        await pageErrorSeen;
      }
    },
    OPTIONS
  );
  expect(pageErrorReport.analysis.status).toBe("invalid-collection");
  expect(pageErrorReport.analysis.errors.join(" ")).toContain(
    "Page error: Async uncaught page crash"
  );
});

test("collection deadline bounds even a stalled journey and closes its page", async ({
  page,
}) => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    const report = await collectMemory(
      page,
      async () => {
        await page.locator("#never-mounted-memory-control").waitFor();
      },
      { ...OPTIONS, timeoutMs: 1000 }
    );
    expect(report.analysis.status).toBe("invalid-collection");
    expect(report.analysis.errors.join(" ")).toContain(
      "Collection deadline exceeded"
    );
    expect(report.analysis.errors.join(" ")).not.toContain(
      "CDP cleanup failed"
    );
    expect(page.isClosed()).toBe(true);
    expect(unhandled).toEqual([]);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
});

test("dedicated worker counts come from live browser workers", async ({
  page,
}) => {
  const worker = await page.evaluateHandle(async () => {
    const url = URL.createObjectURL(
      new Blob(['postMessage("ready");'], { type: "text/javascript" })
    );
    const created = new Worker(url);
    await new Promise<void>((resolve, reject) => {
      created.addEventListener(
        "message",
        () => {
          URL.revokeObjectURL(url);
          resolve();
        },
        { once: true }
      );
      created.addEventListener(
        "error",
        (event) => {
          URL.revokeObjectURL(url);
          reject(new Error(event.message));
        },
        { once: true }
      );
    });
    return created;
  });
  try {
    const report = await collectMemory(
      page,
      async () => {
        await page.evaluate(() => document.title);
      },
      OPTIONS
    );
    expect(report.analysis.blocking).toBe(false);
    expect(report.analysis.metrics.dedicatedWorkers).toMatchObject({
      min: 1,
      max: 1,
      count: 5,
    });
    expect(report.unsupported.serviceWorkers).toBe("Not counted");
  } finally {
    await worker.evaluate((value) => {
      value.terminate();
    });
    await worker.dispose();
  }
});

test("collection deadline returns promptly even when a non-browser journey step never settles", async ({
  page,
}) => {
  const started = performance.now();
  const report = await collectMemory(
    page,
    () =>
      new Promise<void>(() => {
        // Deliberately never resolves so closing the page cannot cancel it.
      }),
    { ...OPTIONS, timeoutMs: 1000 }
  );
  const elapsedMs = performance.now() - started;
  expect(report.analysis.status).toBe("invalid-collection");
  expect(report.analysis.errors.join(" ")).toContain(
    "Collection deadline exceeded"
  );
  expect(page.isClosed()).toBe(true);
  expect(elapsedMs).toBeLessThan(2000);
});

test("real CLI --timeout-ms aborts a stalled startup preflight", async () => {
  const root = resolvePath(import.meta.dirname, "../..");
  const directory = mkdtempSync(join(tmpdir(), "memory-cli-timeout-"));
  const manifestPath = join(directory, "manifest.json");
  const outputDir = join(directory, "evidence");
  writeFileSync(
    manifestPath,
    JSON.stringify({
      mode: "production",
      revision: "a".repeat(40),
      buildId: "timeout-control",
      entrySha256: "b".repeat(64),
      assets: { "/static/js/app.12345678.js": "c".repeat(64) },
    })
  );
  const openSockets = new Set<Socket>();
  let requestCount = 0;
  const server = createServer((_request, _response) => {
    requestCount += 1;
    // Deliberately stall response to verify overall CLI deadline aborts startup preflight.
  });
  server.on("connection", (socket) => {
    openSockets.add(socket);
    socket.on("close", () => {
      openSockets.delete(socket);
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve();
    });
  });
  try {
    const address = server.address();
    if (address === null || typeof address === "string") {
      throw new Error("Expected TCP server address");
    }
    const { port } = address;
    const started = performance.now();
    const result = await new Promise<{
      code: number | null;
      stderr: string;
      stdout: string;
    }>((resolve, reject) => {
      const child = spawn(
        "bun",
        [
          join(root, "scripts/run-memory-lifecycle.ts"),
          "--url",
          `http://127.0.0.1:${port}`,
          "--build-manifest",
          manifestPath,
          "--output-dir",
          outputDir,
          "--timeout-ms",
          "1000",
        ],
        { cwd: root }
      );
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString("utf8");
      });
      child.on("error", reject);
      child.on("close", (code) => {
        resolve({ code, stderr, stdout });
      });
    });
    const elapsedMs = performance.now() - started;
    expect(requestCount).toBeGreaterThan(0);
    expect(result.code, result.stderr).toBe(1);
    expect(result.stdout).toContain('"status":"invalid-collection"');
    expect(elapsedMs).toBeLessThan(3000);
    const rawReport: unknown = JSON.parse(
      readFileSync(join(outputDir, "memory-report.json"), "utf8")
    );
    const parsedReport = reportAnalysisSchema.parse(rawReport);
    expect(parsedReport.analysis.status).toBe("invalid-collection");
    expect(parsedReport.analysis.errors).toContain(
      "Overall collection deadline exceeded"
    );
  } finally {
    for (const socket of openSockets) {
      socket.destroy();
    }
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
    rmSync(directory, { force: true, recursive: true });
  }
});
