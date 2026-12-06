import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve as resolvePath } from "node:path";
import { expect, rs, test } from "@rstest/core";
import {
  appendUnverifiedGuardErrors,
  assertAssetsExercised,
  runBrowserLifecycle,
} from "./run-memory-lifecycle";

const ROOT = resolvePath(import.meta.dirname, "..");
const CLI = join(ROOT, "scripts/run-memory-lifecycle.ts");

test("real CLI missing prerequisites exit nonzero and persist invalid rather than successful empty evidence", () => {
  const directory = mkdtempSync(join(tmpdir(), "memory-cli-"));
  const output = join(directory, "report");
  const run = spawnSync(
    "bun",
    [
      CLI,
      "--url",
      "http://127.0.0.1:4173",
      "--build-manifest",
      join(directory, "missing.json"),
      "--output-dir",
      output,
    ],
    { cwd: ROOT, encoding: "utf8", timeout: 5000 }
  );
  try {
    expect(run.status, run.stderr).toBe(1);
    expect(run.stdout).toContain('"status":"invalid-collection"');
    const report = readFileSync(join(output, "memory-report.json"), "utf8");
    expect(report).toContain('"collection": null');
    expect(report).toContain("ENOENT");
    // Reusing the same output directory cannot overwrite or satisfy a second run.
    const repeated = spawnSync(
      "bun",
      [
        CLI,
        "--url",
        "http://127.0.0.1:4173",
        "--build-manifest",
        join(directory, "missing.json"),
        "--output-dir",
        output,
      ],
      { cwd: ROOT, encoding: "utf8", timeout: 5000 }
    );
    expect(repeated.status).toBe(1);
    expect(readFileSync(join(output, "memory-report.json"), "utf8")).toBe(
      report
    );
  } finally {
    unlinkSync(join(output, "memory-report.json"));
    rmdirSync(output);
    rmdirSync(directory);
  }
});

test("real CLI --help exits zero with documented usage", () => {
  const help = spawnSync("bun", [CLI, "--help"], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 5000,
  });
  expect(help.status, help.stderr).toBe(0);
  expect(help.stdout).toContain("bun run memory:lifecycle");
  expect(help.stdout).toContain("bun run memory:manifest");
});

test("collection finalization fails closed when zero assets load or guard errors occur before final verify", () => {
  expect(() => {
    assertAssetsExercised(0);
  }).toThrow("No production JS/CSS assets were exercised");
  expect(() => {
    assertAssetsExercised(1);
  }).not.toThrow();

  const targetErrors: string[] = [];
  appendUnverifiedGuardErrors({
    guardErrors: ["Unmocked RPC: /fixture.Service/Missing"],
    targetErrors,
    verifiedFinal: false,
  });
  expect(targetErrors).toEqual(["Unmocked RPC: /fixture.Service/Missing"]);

  const verifiedErrors: string[] = [];
  appendUnverifiedGuardErrors({
    guardErrors: ["Unmocked RPC: /fixture.Service/Missing"],
    targetErrors: verifiedErrors,
    verifiedFinal: true,
  });
  expect(verifiedErrors).toEqual([]);
});

test("runBrowserLifecycle bounds browser launch with remaining deadline and closes late browsers", async () => {
  const closeSpy = rs.fn(async () => {
    await Promise.resolve();
  });
  let observedLaunchTimeout = -1;
  const state = {
    browserVersion: undefined,
    collection: undefined,
    errors: [] as string[],
  };
  const started = Date.now();
  await runBrowserLifecycle({
    args: {
      help: false,
      url: "http://127.0.0.1:4173",
      buildManifest: "/tmp/manifest.json",
      outputDir: "/tmp/out",
      collection: {
        warmupCycles: 1,
        sampleCount: 4,
        cyclesPerSample: 1,
        timeoutMs: 1000,
      },
    },
    build: {
      mode: "production",
      revision: "a".repeat(40),
      buildId: "test-build",
      entrySha256: "b".repeat(64),
      assets: { "/static/js/app.12345678.js": "c".repeat(64) },
    },
    state,
    deadlineAt: started + 60,
    launchBrowser: async (options) => {
      observedLaunchTimeout = options.timeout;
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 90);
      });
      return {
        close: closeSpy,
        isConnected: () => true,
        newContext: rs.fn(async () => {
          await Promise.resolve();
          throw new Error("Context should not open after deadline");
        }),
        version: () => "fake-chromium",
      };
    },
    collectPage: async () => {
      await Promise.resolve();
    },
  });
  expect(observedLaunchTimeout).toBeGreaterThan(0);
  expect(observedLaunchTimeout).toBeLessThanOrEqual(60);
  expect(state.errors).toContain("Overall collection deadline exceeded");
  expect(closeSpy).toHaveBeenCalledTimes(1);
});

test("runBrowserLifecycle records startup pageerror events during collectOnPage", async () => {
  const listeners = new Set<(error: Error) => void>();
  const fakePage = {
    off: (_event: "pageerror", listener: (error: Error) => void) => {
      listeners.delete(listener);
    },
    on: (_event: "pageerror", listener: (error: Error) => void) => {
      listeners.add(listener);
    },
  };
  const fakeContext = {
    close: rs.fn(async () => {
      await Promise.resolve();
    }),
    newPage: rs.fn(async () => {
      await Promise.resolve();
      return fakePage;
    }),
  };
  const fakeBrowser = {
    close: rs.fn(async () => {
      await Promise.resolve();
    }),
    isConnected: () => true,
    newContext: rs.fn(async () => {
      await Promise.resolve();
      return fakeContext;
    }),
    version: () => "fake-chromium",
  };
  const state = {
    browserVersion: undefined,
    collection: undefined,
    errors: [] as string[],
  };
  await runBrowserLifecycle({
    args: {
      help: false,
      url: "http://127.0.0.1:4173",
      buildManifest: "/tmp/manifest.json",
      outputDir: "/tmp/out",
      collection: {
        warmupCycles: 1,
        sampleCount: 4,
        cyclesPerSample: 1,
        timeoutMs: 1000,
      },
    },
    build: {
      mode: "production",
      revision: "a".repeat(40),
      buildId: "test-build",
      entrySha256: "b".repeat(64),
      assets: { "/static/js/app.12345678.js": "c".repeat(64) },
    },
    state,
    deadlineAt: Date.now() + 1000,
    launchBrowser: async () => {
      await Promise.resolve();
      return fakeBrowser;
    },
    collectPage: async () => {
      await Promise.resolve();
      for (const listener of listeners) {
        listener(new Error("Startup chunk crash"));
      }
    },
  });
  expect(state.errors).toContain("Runtime error: Startup chunk crash");
});
