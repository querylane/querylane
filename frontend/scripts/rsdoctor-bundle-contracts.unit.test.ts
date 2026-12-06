import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createRsbuild } from "@rsbuild/core";
import { RsdoctorRspackPlugin } from "@rsdoctor/core";
import { afterEach, describe, expect, rs, test } from "@rstest/core";
import { z } from "zod";
import { resolveReactPerformanceMode } from "./react-performance-mode";
import { rendererMatchesBuild } from "./rsdoctor-bundle-contracts";

const FRONTEND_DIR = resolve(import.meta.dirname, "..");
const RSBUILD_CONTRACT_TIMEOUT_MS = 15_000;
const temporaryDirectories: string[] = [];

const rsdoctorDataSchema = z.looseObject({
  data: z.looseObject({
    errors: z.array(
      z.looseObject({
        description: z.string().optional(),
        title: z.string(),
      })
    ),
  }),
});

function createFixtureDir() {
  const dir = mkdtempSync(join(tmpdir(), "querylane-rsdoctor-contract-"));
  temporaryDirectories.push(dir);
  return dir;
}

async function buildWithRendererRule({
  aliases = {},
  entrySource,
  expectedRenderer,
}: {
  aliases?: Record<string, string>;
  entrySource: string;
  expectedRenderer: "react" | "redact";
}) {
  const cwd = createFixtureDir();
  writeFileSync(join(cwd, "entry.js"), entrySource);
  const rules = [rendererMatchesBuild(expectedRenderer)];
  const rsbuild = await createRsbuild({
    cwd,
    rsbuildConfig: {
      logLevel: "silent",
      output: { minify: false },
      performance: { buildCache: false, printFileSize: false },
      resolve: { alias: aliases },
      source: { entry: { index: "./entry.js" } },
      tools: {
        rspack(config) {
          config.resolve ??= {};
          config.resolve.modules = [
            join(FRONTEND_DIR, "node_modules"),
            "node_modules",
          ];
          config.plugins ??= [];
          config.plugins.push(
            new RsdoctorRspackPlugin({
              disableClientServer: true,
              features: {
                bundle: true,
                loader: false,
                plugins: false,
                resolver: false,
                treeShaking: false,
              },
              linter: {
                extends: rules,
              },
              output: {
                mode: "brief",
                options: { type: ["json"] },
              },
            })
          );
        },
      },
    },
  });
  let buildError: unknown;
  try {
    const result = await rsbuild.build();
    await result.close();
  } catch (error) {
    buildError = error;
  }
  const report = rsdoctorDataSchema.parse(
    JSON.parse(readFileSync(join(cwd, "dist/rsdoctor-data.json"), "utf8"))
  );
  return { buildError, errors: report.data.errors };
}

function silenceRsdoctorTemplateWarning() {
  const originalWarn = console.warn;
  return rs.spyOn(console, "warn").mockImplementation((...args: unknown[]) => {
    if (
      typeof args[0] === "string" &&
      args[0].includes("output.devtoolModuleFilenameTemplate")
    ) {
      return;
    }
    originalWarn(...args);
  });
}

afterEach(() => {
  rs.restoreAllMocks();
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

describe("rendererMatchesBuild", () => {
  test(
    "accepts a pure native React bundle",
    async () => {
      silenceRsdoctorTemplateWarning();
      const result = await buildWithRendererRule({
        entrySource:
          'import { createElement } from "react"; globalThis.__el = createElement("div");',
        expectedRenderer: "react",
      });
      expect(result.buildError).toBeUndefined();
      expect(result.errors).toEqual([]);
    },
    RSBUILD_CONTRACT_TIMEOUT_MS
  );

  test(
    "rejects a native React bundle when Redact is expected natively in Rsdoctor 2",
    async () => {
      silenceRsdoctorTemplateWarning();
      const result = await buildWithRendererRule({
        entrySource:
          'import { createElement } from "react"; globalThis.__el = createElement("div");',
        expectedRenderer: "redact",
      });
      expect(result.buildError).toBeInstanceOf(Error);
      const messages = result.errors
        .filter((error) => error.title === "QUERYLANE-RENDERER-MATCHES-BUILD")
        .map((error) => error.description ?? "");
      expect(
        messages.some((message) =>
          message.includes(
            "Selected renderer redact is missing from emitted chunks."
          )
        )
      ).toBe(true);
      expect(
        messages.some((message) =>
          message.includes(
            "Selected renderer redact contains the other runtime:"
          )
        )
      ).toBe(true);
    },
    RSBUILD_CONTRACT_TIMEOUT_MS
  );

  test(
    "accepts a pure Redact bundle",
    async () => {
      silenceRsdoctorTemplateWarning();
      const redactMode = resolveReactPerformanceMode({
        env: { QUERYLANE_RENDERER: "redact" },
        isProduction: true,
      });
      const result = await buildWithRendererRule({
        aliases: redactMode.aliases,
        entrySource:
          'import { createElement } from "react"; globalThis.__el = createElement("div");',
        expectedRenderer: "redact",
      });
      expect(result.buildError).toBeUndefined();
      expect(result.errors).toEqual([]);
    },
    RSBUILD_CONTRACT_TIMEOUT_MS
  );

  test(
    "rejects a Redact bundle that leaks a native React subpath",
    async () => {
      silenceRsdoctorTemplateWarning();
      const redactMode = resolveReactPerformanceMode({
        env: { QUERYLANE_RENDERER: "redact" },
        isProduction: true,
      });
      const { "react/jsx-runtime$": _omitted, ...incompleteAliases } =
        redactMode.aliases;
      const result = await buildWithRendererRule({
        aliases: incompleteAliases,
        entrySource:
          'import { createElement } from "react"; import { jsx } from "react/jsx-runtime"; globalThis.__el = [createElement("div"), jsx("span", {})];',
        expectedRenderer: "redact",
      });
      expect(result.buildError).toBeInstanceOf(Error);
      const messages = result.errors
        .filter((error) => error.title === "QUERYLANE-RENDERER-MATCHES-BUILD")
        .map((error) => error.description ?? "");
      expect(
        messages.some((message) =>
          message.includes(
            "Selected renderer redact contains the other runtime:"
          )
        )
      ).toBe(true);
    },
    RSBUILD_CONTRACT_TIMEOUT_MS
  );

  test(
    "requires react or react-dom rather than standalone scheduler when React is expected",
    async () => {
      silenceRsdoctorTemplateWarning();
      const result = await buildWithRendererRule({
        entrySource:
          'import { unstable_now } from "scheduler"; globalThis.__now = unstable_now();',
        expectedRenderer: "react",
      });
      expect(result.buildError).toBeInstanceOf(Error);
      const messages = result.errors
        .filter((error) => error.title === "QUERYLANE-RENDERER-MATCHES-BUILD")
        .map((error) => error.description ?? "");
      expect(
        messages.some((message) =>
          message.includes(
            "Selected renderer react is missing from emitted chunks."
          )
        )
      ).toBe(true);
    },
    RSBUILD_CONTRACT_TIMEOUT_MS
  );

  test(
    "rejects standalone native scheduler when Redact is expected",
    async () => {
      silenceRsdoctorTemplateWarning();
      const redactMode = resolveReactPerformanceMode({
        env: { QUERYLANE_RENDERER: "redact" },
        isProduction: true,
      });
      const { scheduler$: _omitted, ...incompleteAliases } = redactMode.aliases;
      const result = await buildWithRendererRule({
        aliases: incompleteAliases,
        entrySource:
          'import { createElement } from "react"; import { unstable_now } from "scheduler"; globalThis.__el = [createElement("div"), unstable_now()];',
        expectedRenderer: "redact",
      });
      expect(result.buildError).toBeInstanceOf(Error);
      const messages = result.errors
        .filter((error) => error.title === "QUERYLANE-RENDERER-MATCHES-BUILD")
        .map((error) => error.description ?? "");
      expect(
        messages.some((message) =>
          message.includes(
            "Selected renderer redact contains the other runtime:"
          )
        )
      ).toBe(true);
    },
    RSBUILD_CONTRACT_TIMEOUT_MS
  );
});
