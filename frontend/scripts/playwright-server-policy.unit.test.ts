import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { env } from "node:process";
import { expect, test } from "@rstest/core";

test.each([undefined, "react", "redact"])(
  "canonical container uses private pinned tooling, isolated build output, and renderer %s",
  (renderer) => {
    const directory = mkdtempSync(
      join(tmpdir(), "querylane-container-contract-")
    );
    const runtimeEnv = new Map(Object.entries(env));
    runtimeEnv.set("PATH", `${directory}:${runtimeEnv.get("PATH") ?? ""}`);
    if (renderer === undefined) {
      runtimeEnv.delete("QUERYLANE_RENDERER");
    } else {
      runtimeEnv.set("QUERYLANE_RENDERER", renderer);
    }
    try {
      writeFileSync(
        join(directory, "docker"),
        '#!/usr/bin/env bash\nprintf "%s\\n" "$@"\n',
        { mode: 0o755 }
      );
      const result = spawnSync(
        "bash",
        [
          join(import.meta.dirname, "playwright-container.sh"),
          "bun",
          "run",
          "test:visual",
        ],
        {
          cwd: new URL("../", import.meta.url),
          encoding: "utf8",
          env: Object.fromEntries(runtimeEnv),
          timeout: 30_000,
        }
      );
      expect(result.status).toBe(0);
      const args = result.stdout.trim().split("\n");
      const bootstrap = args.at(-1);
      expect(bootstrap).toContain(
        "npm install --global --prefix /tmp/querylane-playwright-toolchain --silent node@26.13.0 bun@"
      );
      expect(bootstrap).toContain(
        "export PATH=/tmp/querylane-playwright-toolchain/bin:$PATH"
      );
      const volumes = args.flatMap((argument, index) =>
        argument === "--volume" ? [args[index + 1]] : []
      );
      expect(volumes).toContain("/work/dist");
      const environment = args.flatMap((argument, index) =>
        argument === "--env" ? [args[index + 1]] : []
      );
      expect(environment).toContain(
        `QUERYLANE_RENDERER=${renderer ?? "react"}`
      );
    } finally {
      rmSync(directory, { recursive: true });
    }
  }
);

function readConfig(overrides: Record<string, string> = {}): unknown {
  const runtimeEnv = new Map(Object.entries(env));
  for (const name of ["CI", "BASE_URL", "PLAYWRIGHT_BASE_URL"]) {
    runtimeEnv.delete(name);
  }
  const result = spawnSync(
    "bun",
    [
      "--no-install",
      "-e",
      'import config from "./e2e/playwright.config.ts"; console.log(JSON.stringify(config));',
    ],
    {
      cwd: new URL("../", import.meta.url),
      encoding: "utf8",
      env: { ...Object.fromEntries(runtimeEnv), ...overrides },
      timeout: 30_000,
    }
  );
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  return JSON.parse(result.stdout);
}

test("local UI projects share one preview and cannot reuse another workspace", () => {
  const config = readConfig();
  expect(config).not.toHaveProperty("webServer");
  expect(config).toMatchObject({
    projects: [
      {
        name: "ui-preview",
        default: false,
        testMatch: [],
        webServer: { reuseExistingServer: false },
      },
      { name: "chromium", dependencies: ["ui-preview"] },
      { name: "visual-light", dependencies: ["ui-preview"] },
      { name: "visual-dark", dependencies: ["ui-preview"] },
    ],
    retries: 0,
  });
});

test.each(["BASE_URL", "PLAYWRIGHT_BASE_URL"])(
  "%s targets an external preview without starting a server",
  (key) => {
    const url = "https://preview.example.com";
    const config = readConfig({ [key]: url });
    expect(config).toHaveProperty("use.baseURL", url);
    expect(config).not.toHaveProperty("webServer");
    expect(config).toMatchObject({
      projects: [
        { name: "chromium", dependencies: [] },
        { name: "visual-light", dependencies: [] },
        { name: "visual-dark", dependencies: [] },
      ],
    });
  }
);
