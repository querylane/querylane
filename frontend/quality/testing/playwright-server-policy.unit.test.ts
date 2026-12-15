import { execFileSync } from "node:child_process";
import nodePath from "node:path";
import { env } from "node:process";
import { beforeAll, expect, test } from "@rstest/core";
import { z } from "zod";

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

const runnerPolicy = z.object({
  retries: z.number(),
  failOnFlakyTests: z.boolean(),
  forbidOnly: z.boolean(),
  webServer: z.object({ reuseExistingServer: z.boolean() }),
  projects: z.array(z.object({ retries: z.number().optional() })).nonempty(),
});

const loadRunnerPolicies = (ci: boolean) => {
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
      'import app from "./e2e/playwright.config.ts"; import docs from "./e2e/docs.config.ts"; console.log(JSON.stringify({app,docs}));',
    ],
    {
      cwd: new URL("../../", import.meta.url),
      encoding: "utf-8",
      env: Object.fromEntries(runtimeEnv),
      timeout: 30_000,
    }
  );

  return z
    .object({ app: runnerPolicy, docs: runnerPolicy })
    .parse(JSON.parse(output));
};

let args: string[];
let local: ReturnType<typeof loadRunnerPolicies>;
let hosted: ReturnType<typeof loadRunnerPolicies>;

beforeAll(() => {
  args = containerArguments();

  local = loadRunnerPolicies(false);

  hosted = loadRunnerPolicies(true);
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
  "application and docs own their servers and reject retries (CI=%s)",
  (ci) => {
    const policies = ci ? hosted : local;

    for (const runner of Object.values(policies)) {
      expect(runner.webServer.reuseExistingServer).toBe(false);
      expect(runner.forbidOnly).toBe(ci);
      expect(runner.failOnFlakyTests).toBe(true);
      expect(runner.retries).toBe(0);

      expect(
        runner.projects.every(
          (project) => (project.retries ?? runner.retries) === 0
        )
      ).toBe(true);
    }
  }
);
