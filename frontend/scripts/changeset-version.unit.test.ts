import { spawnSync } from "node:child_process";
import {
  copyFileSync,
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
import { z } from "zod";

const frontend = resolve(import.meta.dirname, "..");

function run(
  workspace: string,
  command: string,
  args: readonly string[]
): void {
  const result = spawnSync(command, args, { cwd: workspace, encoding: "utf8" });
  expect(result.status, result.stdout + result.stderr).toBe(0);
}

function prepareReleaseWorkspace(workspace: string): void {
  const manifest = z
    .object({
      name: z.string(),
      packageManager: z.string(),
      scripts: z.object({ "changeset:version": z.string() }),
    })
    .parse(JSON.parse(readFileSync(join(frontend, "package.json"), "utf8")));
  mkdirSync(join(workspace, ".changeset"));
  mkdirSync(join(workspace, "src"));
  for (const path of [
    "biome.jsonc",
    ".changeset/config.json",
    "src/index.css",
  ]) {
    copyFileSync(join(frontend, path), join(workspace, path));
  }
  symlinkSync(join(frontend, "node_modules"), join(workspace, "node_modules"));
  writeFileSync(
    join(workspace, "package.json"),
    JSON.stringify({ ...manifest, private: true, version: "1.0.0" })
  );
  writeFileSync(
    join(workspace, ".changeset/release-note.md"),
    `---\n"${manifest.name}": patch\n---\n\nImprove query plan details.\n\n- Keep query text.\n- Add source ranges.\n`
  );
  run(workspace, "git", ["init", "--quiet", "--initial-branch=main"]);
}

test("release versioning leaves its generated changelog ready for the frontend quality gate", () => {
  const workspace = mkdtempSync(join(tmpdir(), "querylane-release-version-"));
  const biome = join(workspace, "node_modules/.bin/biome");
  try {
    prepareReleaseWorkspace(workspace);
    run(workspace, biome, [
      "check",
      "--error-on-warnings",
      ".changeset/release-note.md",
    ]);
    run(workspace, "bun", ["run", "changeset:version"]);
    const changelog = readFileSync(join(workspace, "CHANGELOG.md"), "utf8");
    expect(changelog).toContain("## 1.0.1");
    expect(changelog).toContain("  - Add source ranges.");
    run(workspace, biome, ["check", "--error-on-warnings", "CHANGELOG.md"]);
  } finally {
    rmSync(workspace, { recursive: true });
  }
});
