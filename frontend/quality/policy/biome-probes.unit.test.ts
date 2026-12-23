import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import nodePath from "node:path";
import { beforeAll, describe, expect, test } from "@rstest/core";
import { z } from "zod";
import { biomeProbes } from "./biome-probes.fixture";

const root = nodePath.resolve(import.meta.dirname, "../..");

const diagnosticLocation = z.object({ path: z.string() });

const biomeReport = z.object({
  summary: z.object({
    diagnosticsNotPrinted: z.literal(0),
    skipped: z.literal(0),
    unchanged: z.int().nonnegative(),
  }),
  diagnostics: z.array(
    z.object({
      category: z.string(),
      severity: z.string(),
      location: diagnosticLocation,
    })
  ),
});

const runBiomeBatch = (files: readonly string[], status: 0 | 1) => {
  const result = spawnSync(
    nodePath.join(root, "node_modules/.bin/biome"),
    [
      "lint",
      "--reporter=json",
      "--max-diagnostics=none",
      "--error-on-warnings",
      ...files,
    ],
    { cwd: root, encoding: "utf-8" }
  );

  expect(result.status, result.stdout + result.stderr).toBe(status);

  const report = biomeReport.parse(JSON.parse(result.stdout));

  expect(report.summary.unchanged).toBe(files.length);

  return report.diagnostics;
};

describe("biome", () => {
  const violations = new Set<string>();

  beforeAll(() => {
    const directory = mkdtempSync(
      nodePath.join(root, "quality/policy", "quality-probe-")
    );

    const sources = biomeProbes.map((probe, index) => ({
      ...probe,
      file: nodePath.join(
        directory,
        probe.suffix === "json"
          ? "package.json"
          : `probe-${index}.${probe.suffix}`
      ),
    }));

    const files = sources.map(({ file }) => file);

    try {
      writeFileSync(
        nodePath.join(directory, "source.ts"),
        'export const read = () => "ready";\n'
      );

      for (const { file, invalid } of sources) {
        writeFileSync(file, invalid);
      }

      const rejected = runBiomeBatch(files, 1);

      for (const { file, name, rule, valid } of sources) {
        const reported = rejected.some(
          ({ category, location, severity }) =>
            severity === "error" &&
            nodePath.resolve(root, location.path) === file &&
            category.endsWith(`/${rule}`)
        );

        if (reported) {
          violations.add(name);
        }

        writeFileSync(file, valid);
      }

      expect(runBiomeBatch(files, 0)).toEqual([]);
    } finally {
      rmSync(directory, { recursive: true });
    }
  });

  test.each(biomeProbes)(
    "enforces $name without rejecting valid alternatives",
    ({ name }) => {
      expect(violations).toContain(name);
    }
  );
});
