import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve as resolvePath } from "node:path";
import process from "node:process";
import { chromium, type Page } from "playwright";
import { z } from "zod";
import {
  MEMORY_FIXTURE_ID,
  prepareMemoryJourney,
} from "../e2e/memory/memory-journey";
import { observeTask } from "../src/lib/background-task";
import {
  guardMemoryBuild,
  memoryBuildSchema,
  memorySha256,
} from "./memory-build";
import { collectMemory } from "./memory-collector";
import { analyzeMemory } from "./memory-detector";
import { MEMORY_HELP, parseMemoryArguments } from "./memory-options";

const ROOT = resolvePath(import.meta.dirname, "..");
const FIXTURE_PATHS = [
  "e2e/memory/memory-journey.ts",
  "e2e/tests/helpers.ts",
  "e2e/tests/data-explorer-fixtures.ts",
  "e2e/visual/console-resource-fixtures.ts",
  "e2e/visual/data-grid-fixtures.ts",
  "e2e/visual/serve-service.ts",
  "src/test/fixtures/console-resource-fixtures.ts",
  "src/test/fixtures/data-grid-fixtures.ts",
];
const MAX_REPORT_BYTES = 1_048_576;
const ACTION_TIMEOUT_MS = 5000;
const NAVIGATION_TIMEOUT_MS = 10_000;
const MAX_ERRORS = 20;
const MAX_ERROR_LENGTH = 1000;
const MAX_FAILURE_LENGTH = 5000;
const TEARDOWN_TIMEOUT_MS = 500;

async function settleWithin(
  task: Promise<unknown> | undefined,
  budgetMs: number
): Promise<void> {
  if (task === undefined) {
    return;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      task,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, budgetMs);
        timer.unref();
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
type MemoryArguments = Extract<
  ReturnType<typeof parseMemoryArguments>,
  { help: false }
>;
type MemoryBuild = z.infer<typeof memoryBuildSchema>;
interface MemoryRunState {
  browserVersion: string | undefined;
  collection: Awaited<ReturnType<typeof collectMemory>> | undefined;
  errors: string[];
}

function sourceIdentity() {
  const require = createRequire(import.meta.url);
  const packageValue: unknown = JSON.parse(
    readFileSync(require.resolve("playwright/package.json"), "utf8")
  );
  const { version } = z.object({ version: z.string() }).parse(packageValue);
  return {
    runnerRevision: execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: ROOT,
      encoding: "utf8",
    }).trim(),
    dirty:
      execFileSync("git", ["status", "--porcelain"], {
        cwd: ROOT,
        encoding: "utf8",
      }).trim().length > 0,
    node: process.version,
    bun: process.versions["bun"] ?? null,
    playwright: version,
    platform: process.platform,
    collectorHashes: Object.fromEntries(
      [
        "scripts/memory-detector.ts",
        "scripts/memory-collector.ts",
        "scripts/memory-build.ts",
        "scripts/memory-options.ts",
        "scripts/run-memory-lifecycle.ts",
      ].map((path) => [path, memorySha256(readFileSync(join(ROOT, path)))])
    ),
    fixtureId: MEMORY_FIXTURE_ID,
    fixtureHashes: Object.fromEntries(
      FIXTURE_PATHS.map((path) => [
        path,
        memorySha256(readFileSync(join(ROOT, path))),
      ])
    ),
  };
}

function assertAssetsExercised(loadedAssetsCount: number) {
  if (loadedAssetsCount === 0) {
    throw new Error("No production JS/CSS assets were exercised");
  }
}

function appendUnverifiedGuardErrors({
  guardErrors,
  targetErrors,
  verifiedFinal,
}: {
  guardErrors: readonly string[];
  targetErrors: string[];
  verifiedFinal: boolean;
}) {
  if (!verifiedFinal) {
    for (const message of guardErrors) {
      if (targetErrors.length < MAX_ERRORS) {
        targetErrors.push(message.slice(0, MAX_ERROR_LENGTH));
      }
    }
  }
}

interface MemoryPageHandle {
  off: (event: "pageerror", listener: (error: Error) => void) => unknown;
  on: (event: "pageerror", listener: (error: Error) => void) => unknown;
}
interface MemoryContextHandle<
  PageHandle extends MemoryPageHandle = MemoryPageHandle,
> {
  close: () => Promise<void>;
  newPage: () => Promise<PageHandle>;
}
interface MemoryBrowserHandle<
  PageHandle extends MemoryPageHandle = MemoryPageHandle,
> {
  close: () => Promise<void>;
  isConnected: () => boolean;
  newContext: (options: {
    locale: string;
    reducedMotion: "reduce";
    serviceWorkers: "block";
    timezoneId: string;
    viewport: { height: number; width: number };
  }) => Promise<MemoryContextHandle<PageHandle>>;
  version: () => string;
}
interface CollectPageInput {
  args: MemoryArguments;
  build: MemoryBuild;
  deadlineAt: number;
  state: MemoryRunState;
}
interface RunBrowserLifecycleInput<PageHandle extends MemoryPageHandle> {
  args: MemoryArguments;
  build: MemoryBuild;
  collectPage: (page: PageHandle, input: CollectPageInput) => Promise<void>;
  deadlineAt?: number | undefined;
  launchBrowser: (options: {
    headless: boolean;
    timeout: number;
  }) => Promise<MemoryBrowserHandle<PageHandle>>;
  state: MemoryRunState;
}

function remainingBudgetMs(deadlineAt: number): number {
  return deadlineAt - Date.now();
}

async function collectOnPage(page: Page, input: CollectPageInput) {
  const { args, build, deadlineAt, state } = input;
  const remaining = Math.max(1, remainingBudgetMs(deadlineAt));
  page.setDefaultTimeout(Math.min(ACTION_TIMEOUT_MS, remaining));
  page.setDefaultNavigationTimeout(Math.min(NAVIGATION_TIMEOUT_MS, remaining));
  const guard = await guardMemoryBuild(page, args.url, build);
  let verifiedFinal = false;
  try {
    await guard.verifyUnchanged();
    const roundTrip = await prepareMemoryJourney(page, args.url);
    state.collection = await collectMemory(page, roundTrip, {
      ...args.collection,
      deadlineAtMs: deadlineAt,
    });
    await guard.verifyUnchanged();
    verifiedFinal = true;
    assertAssetsExercised(guard.loadedAssets.size);
  } finally {
    appendUnverifiedGuardErrors({
      guardErrors: guard.errors,
      targetErrors: state.errors,
      verifiedFinal,
    });
  }
}

async function runBrowserSession<PageHandle extends MemoryPageHandle>(
  launched: MemoryBrowserHandle<PageHandle>,
  input: CollectPageInput & {
    collectPage: (page: PageHandle, input: CollectPageInput) => Promise<void>;
  }
) {
  const { args, build, collectPage, deadlineAt, state } = input;
  const context = await launched.newContext({
    serviceWorkers: "block",
    viewport: { width: 1280, height: 900 },
    timezoneId: "UTC",
    locale: "en-US",
    reducedMotion: "reduce",
  });
  try {
    const page = await context.newPage();
    const onPageError = (error: Error) => {
      if (state.errors.length < MAX_ERRORS) {
        state.errors.push(
          `Runtime error: ${error.message.slice(0, MAX_ERROR_LENGTH)}`
        );
      }
    };
    page.on("pageerror", onPageError);
    try {
      await collectPage(page, { args, build, deadlineAt, state });
    } finally {
      page.off("pageerror", onPageError);
    }
  } finally {
    if (launched.isConnected()) {
      await context.close();
    }
  }
}

async function runBrowserLifecycle<PageHandle extends MemoryPageHandle>(
  input: RunBrowserLifecycleInput<PageHandle>
) {
  const { args, build, collectPage, launchBrowser, state } = input;
  const deadlineAt = input.deadlineAt ?? Date.now() + args.collection.timeoutMs;
  const { errors } = state;
  const initialRemaining = remainingBudgetMs(deadlineAt);
  if (initialRemaining <= 0) {
    errors.push("Overall collection deadline exceeded");
    return;
  }
  let browser: MemoryBrowserHandle<PageHandle> | undefined;
  let deadlineClose: Promise<void> | undefined;
  let timedOut = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timeout = setTimeout(() => {
      timedOut = true;
      errors.push("Overall collection deadline exceeded");
      reject(new Error("Overall collection deadline exceeded"));
      if (browser !== undefined) {
        deadlineClose = observeTask(browser.close(), (error: unknown) => {
          errors.push(`Deadline browser cleanup failed: ${String(error)}`);
        }).finished;
      }
    }, initialRemaining);
  });
  const run = observeTask(
    (async () => {
      const launchBudget = remainingBudgetMs(deadlineAt);
      if (launchBudget <= 0) {
        throw new Error("Overall collection deadline exceeded");
      }
      const launched = await launchBrowser({
        headless: true,
        timeout: Math.min(NAVIGATION_TIMEOUT_MS, launchBudget),
      });
      if (timedOut) {
        await launched.close();
        return;
      }
      browser = launched;
      state.browserVersion = launched.version();
      await runBrowserSession(launched, {
        args,
        build,
        collectPage,
        deadlineAt,
        state,
      });
    })(),
    (error: unknown) => {
      if (!timedOut) {
        errors.push(failureMessage(error));
      }
    }
  ).finished;
  try {
    await Promise.race([run, deadline]);
  } catch (error: unknown) {
    if (!timedOut) {
      errors.push(failureMessage(error));
    }
  } finally {
    clearTimeout(timeout);
    const closeTask =
      deadlineClose ??
      (browser?.isConnected() === true
        ? observeTask(browser.close(), (error: unknown) => {
            errors.push(`Browser cleanup failed: ${String(error)}`);
          }).finished
        : undefined);
    await settleWithin(closeTask, TEARDOWN_TIMEOUT_MS);
    if (!timedOut) {
      await run;
    }
  }
}

function failureMessage(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(
    0,
    MAX_FAILURE_LENGTH
  );
}

async function runEvidence(args: MemoryArguments): Promise<number> {
  const deadlineAt = Date.now() + args.collection.timeoutMs;
  // New private directory bounds storage to one report and rejects stale evidence.
  mkdirSync(args.outputDir, { mode: 0o700 });
  const startedAt = new Date().toISOString();
  const errors: string[] = [];
  const state: MemoryRunState = {
    errors,
    collection: undefined,
    browserVersion: undefined,
  };
  let metadata: ReturnType<typeof sourceIdentity> | undefined;
  let build: MemoryBuild | undefined;
  try {
    metadata = sourceIdentity();
    if (statSync(args.buildManifest).size > MAX_REPORT_BYTES) {
      throw new Error("Build identity exceeds 1 MiB");
    }
    const rawBuild: unknown = JSON.parse(
      readFileSync(args.buildManifest, "utf8")
    );
    build = memoryBuildSchema.parse(rawBuild);
    await runBrowserLifecycle({
      args,
      build,
      collectPage: collectOnPage,
      deadlineAt,
      launchBrowser: (options) => chromium.launch(options),
      state,
    });
  } catch (error: unknown) {
    errors.push(failureMessage(error));
  }
  const { collection, browserVersion } = state;
  const samples = collection?.samples ?? [];
  const analysis = analyzeMemory(samples, {
    errors: [...(collection?.analysis.errors ?? []), ...errors],
    expectedSamples: args.collection.sampleCount,
  });
  const report = {
    schemaVersion: 1,
    entrypoint: "production-spa-with-hermetic-rpc-fixtures",
    startedAt,
    finishedAt: new Date().toISOString(),
    identity: {
      ...metadata,
      build: build ?? null,
      browserVersion: browserVersion ?? null,
      origin: args.url,
    },
    assumptions: [
      "Build manifest is supplied by the build owner: hashes are verified, revision/mode are attested, not inferred from an existing dist directory.",
      "Service workers blocked for network isolation; not a service-worker lifetime test.",
      "Single-run results are calibration evidence only; no leak or saved-bytes claim.",
    ],
    collection: collection ?? null,
    analysis,
  };
  const json = JSON.stringify(report, null, 2);
  if (Buffer.byteLength(json) > MAX_REPORT_BYTES) {
    throw new Error("Report exceeds 1 MiB storage bound");
  }
  writeFileSync(join(args.outputDir, "memory-report.json"), json, {
    mode: 0o600,
    flag: "wx",
  });
  console.log(
    JSON.stringify({
      status: analysis.status,
      blocking: analysis.blocking,
      sampleCount: samples.length,
      report: join(args.outputDir, "memory-report.json"),
    })
  );
  return analysis.blocking ? 1 : 0;
}

async function main(): Promise<number> {
  let args: ReturnType<typeof parseMemoryArguments>;
  try {
    args = parseMemoryArguments(process.argv.slice(2));
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
  if (args.help) {
    console.log(MEMORY_HELP);
    return 0;
  }
  return await runEvidence(args);
}

if (import.meta.main) {
  try {
    process.exit(await main());
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

export {
  appendUnverifiedGuardErrors,
  assertAssetsExercised,
  runBrowserLifecycle,
};
