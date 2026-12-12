import { execFileSync, spawnSync } from "node:child_process";
import { join } from "node:path";
import { env } from "node:process";
import { expect, test } from "@rstest/core";
import { z } from "zod";

test("the canonical container isolates artifacts and preserves Playwright arguments", () => {
  const command = ["bun", "run", "test:visual", "--grep", "table | workbench"];
  const output = execFileSync(
    "bash",
    [
      join(import.meta.dirname, "playwright-container.sh"),
      "--dry-run",
      ...command,
    ],
    {
      cwd: new URL("../", import.meta.url),
      encoding: "utf8",
    }
  );
  const args = z.array(z.string()).parse(JSON.parse(output));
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

test("local E2E cannot silently reuse a server from another workspace", () => {
  const runtimeEnv = new Map(Object.entries(env));
  for (const name of ["CI", "BASE_URL", "PLAYWRIGHT_BASE_URL"]) {
    runtimeEnv.delete(name);
  }
  const result = spawnSync(
    "bun",
    [
      "--no-install",
      "-e",
      'import config from "./e2e/playwright.config.ts"; const server = config.webServer; if (!server || Array.isArray(server) || server.reuseExistingServer !== false) { throw new Error("Local E2E must own its server"); }',
    ],
    {
      cwd: new URL("../", import.meta.url),
      encoding: "utf8",
      env: Object.fromEntries(runtimeEnv),
      timeout: 30_000,
    }
  );
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
});
