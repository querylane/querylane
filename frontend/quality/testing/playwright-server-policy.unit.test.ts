import { execFileSync } from "node:child_process";
import nodePath from "node:path";
import { env } from "node:process";
import { beforeAll, expect, test } from "@rstest/core";
import { z } from "zod";

const WORKER_EXIT = /^Error: worker process exited unexpectedly \(code=/u;
const PLAYWRIGHT_BASE_URL_KEY = "baseURL";

const command = [
  "bun",
  "run",
  "playwright",
  "test",
  "--project=visual-dark",
  "--grep",
  "table | workbench",
];

const containerArguments = () => {
  const output = execFileSync(
    "bash",
    [
      nodePath.join(import.meta.dirname, "playwright-container.sh"),
      "--dry-run",
      ...command,
    ],
    {
      cwd: new URL("../../", import.meta.url),
      encoding: "utf-8",
    }
  );

  return z.array(z.string()).parse(JSON.parse(output));
};

const server = z.object({ reuseExistingServer: z.boolean() });

const retryCondition = z.object({ condition: z.string(), count: z.number() });

const projectPolicy = z.object({
  default: z.boolean().optional(),
  dependencies: z.array(z.string()).optional(),
  name: z.string(),
  retries: z.unknown().optional(),
  testMatch: z.array(z.unknown()).optional(),
  webServer: server.optional(),
});

const runnerPolicy = z.object({
  retries: z.union([z.number(), z.array(retryCondition)]),
  failOnFlakyTests: z.boolean(),
  forbidOnly: z.boolean(),
  webServer: server.optional(),
  projects: z.array(projectPolicy).nonempty(),
});

const snapshots = z.object({
  aria: z.boolean(),
  dom: z.boolean(),
  screen: z.boolean(),
});

const applicationPolicy = runnerPolicy.extend({
  retryStrategy: z.string(),
  use: z.object({
    [PLAYWRIGHT_BASE_URL_KEY]: z.string(),
    reducedMotion: z.string(),
    trace: z.object({
      mode: z.string(),
      snapshots,
    }),
  }),
});

const loadRunnerPolicies = (
  ci: boolean,
  overrides: Record<string, string> = {}
) => {
  const runtimeEnv = new Map(Object.entries(env));

  for (const name of ["BASE_URL", "PLAYWRIGHT_BASE_URL", "DOCS_BASE_URL"]) {
    runtimeEnv.delete(name);
  }

  runtimeEnv.set("CI", String(ci));

  const output = execFileSync(
    "bun",
    [
      "--no-install",
      "-e",
      'import app from "./e2e/playwright.config.ts"; import docs from "./e2e/docs.config.ts"; console.log(JSON.stringify({app,docs}, (_, value) => value instanceof RegExp ? value.source : value));',
    ],
    {
      cwd: new URL("../../", import.meta.url),
      encoding: "utf-8",
      env: { ...Object.fromEntries(runtimeEnv), ...overrides },
      timeout: 30_000,
    }
  );

  return z
    .object({ app: applicationPolicy, docs: runnerPolicy })
    .parse(JSON.parse(output));
};

let args: string[];
let local: ReturnType<typeof loadRunnerPolicies>;
let hosted: ReturnType<typeof loadRunnerPolicies>;
const PREVIEW_URL = "https://preview.example.com";

let external: {
  BASE_URL: ReturnType<typeof loadRunnerPolicies>;
  PLAYWRIGHT_BASE_URL: ReturnType<typeof loadRunnerPolicies>;
};

beforeAll(() => {
  args = containerArguments();

  local = loadRunnerPolicies(false);

  hosted = loadRunnerPolicies(true);

  external = {
    BASE_URL: loadRunnerPolicies(false, { BASE_URL: PREVIEW_URL }),
    PLAYWRIGHT_BASE_URL: loadRunnerPolicies(false, {
      PLAYWRIGHT_BASE_URL: PREVIEW_URL,
    }),
  };
});

test("the canonical container isolates artifacts and preserves Playwright arguments", () => {
  expect(args.slice(0, 2)).toEqual(["docker", "run"]);
  expect(args.slice(-command.length)).toEqual(command);
  expect(args).toContain("26.13.0");

  const bootstrap = args[args.indexOf("-ec") + 1];

  expect(bootstrap).toContain(
    "npm install --global --prefix /tmp/querylane-playwright-toolchain"
  );

  expect(bootstrap).toContain(
    "export PATH=/tmp/querylane-playwright-toolchain/bin:$PATH"
  );

  expect(bootstrap).toContain("--cache-dir=/work/node_modules/.cache/bun");

  const volumes = args.flatMap((argument, index) =>
    argument === "--volume" ? [args[index + 1]] : []
  );

  expect(volumes).toContain("/work/dist");
  expect(volumes).toContain("/work/node_modules");
});

test.each([false, true])(
  "local runs isolate servers and reject flaky outcomes (CI=%s)",
  (ci) => {
    const { app, docs } = ci ? hosted : local;

    expect(docs.webServer?.reuseExistingServer).toBe(false);
    expect(docs.retries).toBe(0);

    for (const runner of [app, docs]) {
      expect(runner.forbidOnly).toBe(ci);
      expect(runner.failOnFlakyTests).toBe(true);

      for (const project of runner.projects) {
        expect(project.retries).toBeUndefined();
      }
    }

    expect(app.webServer).toBeUndefined();

    expect(app.projects).toMatchObject([
      {
        name: "ui-preview",
        default: false,
        testMatch: [],
        webServer: { reuseExistingServer: false },
      },
      { name: "chromium", dependencies: ["ui-preview"] },
      { name: "visual-light", dependencies: ["ui-preview"] },
      { name: "visual-dark", dependencies: ["ui-preview"] },
    ]);
  }
);

test("hosted CI diagnoses a worker exit, never retries an assertion, and retains trace snapshots", () => {
  expect(local.app.retries).toBe(0);

  expect(hosted.app.retries).toEqual([
    {
      condition: WORKER_EXIT.source,
      count: 1,
    },
  ]);

  expect(hosted.app.retryStrategy).toBe("deferred");

  expect(hosted.app.use.trace).toEqual({
    mode: "retain-on-failure",
    snapshots: { aria: true, dom: true, screen: true },
  });

  expect(hosted.app.use.reducedMotion).toBe("reduce");
});

test.each(["BASE_URL", "PLAYWRIGHT_BASE_URL"] as const)(
  "%s targets an external preview without starting a server",
  (key) => {
    const { app } = external[key];

    expect(app.use.baseURL).toBe(PREVIEW_URL);
    expect(app.webServer).toBeUndefined();

    expect(app.projects).toEqual([
      { name: "chromium", dependencies: [] },
      { name: "visual-light", default: false, dependencies: [] },
      { name: "visual-dark", default: false, dependencies: [] },
    ]);
  }
);
