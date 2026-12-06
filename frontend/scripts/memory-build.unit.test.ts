import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test } from "@rstest/core";
import { memoryBuildSchema, memorySha256 } from "./memory-build";
import { buildMemoryManifest } from "./write-memory-manifest";

const ROOT = resolve(import.meta.dirname, "..");
const MANIFEST_CLI = join(ROOT, "scripts/write-memory-manifest.ts");

test("build identity accepts the copied theme initializer but rejects undeclared root scripts and unsafe paths", () => {
  const build = {
    mode: "production",
    revision: "1".repeat(40),
    buildId: "copied-initializer-contract",
    entrySha256: memorySha256("entry"),
    assets: {
      "/theme-init.js": memorySha256("theme"),
      "/static/js/main.fixture.js": memorySha256("app"),
    },
  };
  expect(memoryBuildSchema.parse(build).assets).toEqual(build.assets);
  for (const path of [
    "/unknown.js",
    "/theme-init.js?modified=1",
    "/static/../theme-init.js",
    "/static/js/a..b.js",
    "/static//main.fixture.js",
    "/static/js/unhashed.js",
    "https://example.com/theme-init.js",
  ]) {
    expect(
      memoryBuildSchema.safeParse({
        ...build,
        assets: { [path]: memorySha256("unexpected") },
      }).success
    ).toBe(false);
  }
});

test("manifest generator hashes immutable production bytes, rejects symlinks, and never overwrites", () => {
  const directory = mkdtempSync(join(tmpdir(), "memory-manifest-"));
  const distDir = join(directory, "dist");
  const output = join(directory, "memory-build.json");
  const revision = "a".repeat(40);
  try {
    mkdirSync(join(distDir, "static/js"), { recursive: true });
    writeFileSync(
      join(distDir, "index.html"),
      "<!doctype html><title>App</title>"
    );
    writeFileSync(join(distDir, "theme-init.js"), "window.__theme = 1;");
    writeFileSync(
      join(distDir, "static/js/index.abc123.js"),
      "console.log('ok');"
    );
    const manifest = buildMemoryManifest({
      distDir,
      revision,
      buildId: "local-test-1",
    });
    expect(manifest.mode).toBe("production");
    expect(manifest.entrySha256).toBe(
      createHash("sha256")
        .update("<!doctype html><title>App</title>")
        .digest("hex")
    );
    expect(manifest.assets).toEqual({
      "/static/js/index.abc123.js": createHash("sha256")
        .update("console.log('ok');")
        .digest("hex"),
      "/theme-init.js": createHash("sha256")
        .update("window.__theme = 1;")
        .digest("hex"),
    });

    const first = spawnSync(
      "bun",
      [
        MANIFEST_CLI,
        "--dist-dir",
        distDir,
        "--revision",
        revision,
        "--build-id",
        "local-test-1",
        "--output",
        output,
      ],
      { cwd: ROOT, encoding: "utf8", timeout: 5000 }
    );
    expect(first.status, first.stderr).toBe(0);
    const saved = readFileSync(output, "utf8");
    expect(memoryBuildSchema.parse(JSON.parse(saved))).toEqual(manifest);

    // Reusing an existing manifest path must fail closed without overwriting.
    const second = spawnSync(
      "bun",
      [
        MANIFEST_CLI,
        "--dist-dir",
        distDir,
        "--revision",
        revision,
        "--build-id",
        "local-test-2",
        "--output",
        output,
      ],
      { cwd: ROOT, encoding: "utf8", timeout: 5000 }
    );
    expect(second.status).toBe(1);
    expect(readFileSync(output, "utf8")).toBe(saved);

    // Symlinks inside the immutable build directory must fail closed.
    symlinkSync(
      join(distDir, "theme-init.js"),
      join(distDir, "static/js/link.abc123.js")
    );
    expect(() =>
      buildMemoryManifest({ distDir, revision, buildId: "local-test-3" })
    ).toThrow("Symlink is not allowed");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
