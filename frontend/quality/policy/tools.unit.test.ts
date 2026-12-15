import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import nodePath from "node:path";
import { beforeAll, describe, expect, test } from "@rstest/core";
import { z } from "zod";

const root = nodePath.resolve(import.meta.dirname, "../..");
const compilers = ["tsrs", "tsc"];

const rejectOversizedSource = () => {
  const directory = mkdtempSync(
    nodePath.join(root, "quality/policy/quality-probe-")
  );

  const file = nodePath.join(directory, "oversized.ts");

  try {
    writeFileSync(
      nodePath.join(directory, "valid.ts"),
      "export const ready = true;\n"
    );

    writeFileSync(file, `//${" ".repeat(1_048_576)}\n`);

    const result = spawnSync(
      nodePath.join(root, "node_modules/.bin/biome"),
      ["lint", "--error-on-warnings", directory],
      {
        cwd: root,
        encoding: "utf-8",
      }
    );

    return result;
  } finally {
    rmSync(directory, { recursive: true });
  }
};

const biomeProbes = [
  {
    name: "default imports require a default export",
    rule: "noUnresolvedDefaultImport",
    suffix: "ts",
    invalid: 'import read from "./source"; export const value = read();\n',
    valid: 'import { read } from "./source"; export const value = read();\n',
  },
  {
    name: "explicit buffer creation",
    rule: "noBufferConstructor",
    suffix: "unit.test.ts",
    invalid:
      'import { Buffer } from "node:buffer";\nexport const bytes = new Buffer("abc");\n',
    valid:
      'import { Buffer } from "node:buffer";\nexport const bytes = Buffer.from("abc");\n',
  },
  {
    name: "set operations without redundant copies",
    rule: "noUselessSetConstruction",
    suffix: "unit.test.ts",
    invalid:
      "const left = new Set([1]);\nconst right = new Set([2]);\nexport const joined = left.union(new Set(right));\n",
    valid:
      "const left = new Set([1]);\nconst right = new Set([2]);\nexport const joined = left.union(right);\nexport const defensiveCopy = new Set(right);\n",
  },
  {
    name: "dense array removal",
    rule: "noArrayDelete",
    suffix: "unit.test.ts",
    invalid:
      "export const remove = () => { const items = [1, 2]; delete items[0]; return items; }\n",
    valid:
      "export const remove = () => { const items = [1, 2]; items.shift(); return items; }\n",
  },
  {
    name: "event target across suspension",
    rule: "noLateCurrentTargetAccess",
    suffix: "unit.test.ts",
    invalid:
      'export const listen = (onTarget: (target: EventTarget | null) => void, work: () => Promise<void>) => { document.addEventListener("click", async (event) => { await work(); onTarget(event.currentTarget); }); }\n',
    valid:
      'export const listen = (onTarget: (target: EventTarget | null) => void, work: () => Promise<void>) => { document.addEventListener("click", async (event) => { const target = event.currentTarget; await work(); onTarget(target); }); }\n',
  },
  {
    name: "spreading resolved values",
    rule: "noMisusedSpread",
    suffix: "unit.test.ts",
    invalid: "export const result = { ...Promise.resolve({ id: 1 }) };\n",
    valid:
      'export const read = async (input: Promise<{ id: number }>) => ({ ...(await input), status: "ready" });\n',
  },
];

const biomeReport = z.object({
  diagnostics: z.array(
    z.object({
      category: z.string(),
      location: z.object({ path: z.string() }),
    })
  ),
});

const runBiomeBatch = (files: readonly string[], status: 0 | 1) => {
  const result = spawnSync(
    nodePath.join(root, "node_modules/.bin/biome"),
    ["lint", "--reporter=json", "--error-on-warnings", ...files],
    { cwd: root, encoding: "utf-8" }
  );

  expect(result.status, result.stdout + result.stderr).toBe(status);

  return biomeReport.parse(JSON.parse(result.stdout)).diagnostics;
};

describe("biome", () => {
  const rulesByFile = new Map<string, string>();

  beforeAll(() => {
    const directory = mkdtempSync(
      nodePath.join(root, "quality/policy", "quality-probe-")
    );

    const sources = biomeProbes.map((probe, index) => ({
      ...probe,
      file: nodePath.join(directory, `probe-${index}.${probe.suffix}`),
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

      for (const { file, rule, valid } of sources) {
        const violation = rejected.find(
          ({ category, location }) =>
            nodePath.resolve(root, location.path) === file &&
            category.endsWith(`/${rule}`)
        );

        if (violation) {
          rulesByFile.set(rule, violation.category);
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
    ({ rule }) => {
      expect(rulesByFile.get(rule)).toContain(rule);
    }
  );
});

const runFixes = () => {
  const directory = mkdtempSync(
    nodePath.join(root, "src/lib/domain", "quality-probe-")
  );

  const file = nodePath.join(directory, "probe.ts");

  try {
    writeFileSync(
      file,
      "export const count:(values:readonly string[])=>number=(values)=>values.length;\n"
    );

    return Array.from({ length: 2 }, () => {
      const biome = spawnSync(
        nodePath.join(root, "node_modules/.bin/biome"),
        ["check", "--write", file],
        { cwd: root, encoding: "utf-8" }
      );

      const oxlint = spawnSync(
        nodePath.join(root, "node_modules/.bin/oxlint"),
        [
          "--config",
          "oxlint.config.ts",
          "--type-aware",
          "--deny-warnings",
          "--fix",
          file,
        ],
        { cwd: root, encoding: "utf-8" }
      );

      return {
        biome: biome.status,
        oxlint: oxlint.status,
        source: readFileSync(file, "utf-8"),
      };
    });
  } finally {
    rmSync(directory, { recursive: true });
  }
};

const dividerSource = 'export const rows = <div className="divide-y" />;\n';

const checkDividers = () => {
  const directory = mkdtempSync(
    nodePath.join(root, "quality/policy", "quality-probe-")
  );

  const file = nodePath.join(directory, "probe.tsx");

  try {
    writeFileSync(file, dividerSource);

    const result = spawnSync(
      nodePath.join(root, "node_modules/.bin/biome"),
      ["lint", "--write", "--unsafe", file],
      { cwd: root, encoding: "utf-8" }
    );

    return { result, source: readFileSync(file, "utf-8") };
  } finally {
    rmSync(directory, { recursive: true });
  }
};

const sortCva = () =>
  spawnSync(
    nodePath.join(root, "node_modules/.bin/biome"),
    [
      "lint",
      "--config-path=biome.jsonc",
      "--write",
      "--unsafe",
      "--only=nursery/useTailwindSortedClasses",
      "--stdin-file-path=src/quality-probe.ts",
    ],
    {
      cwd: root,
      encoding: "utf-8",
      input:
        'const variants = cva("", { variants: { size: { small: "px-2 flex" } } });\n',
    }
  );

describe("real formatter, size and fix contracts", () => {
  let oversized: ReturnType<typeof rejectOversizedSource>;
  let passes: ReturnType<typeof runFixes>;
  let divider: ReturnType<typeof checkDividers>;
  let sorted: ReturnType<typeof sortCva>;

  beforeAll(() => {
    oversized = rejectOversizedSource();

    passes = runFixes();

    divider = checkDividers();

    sorted = sortCva();
  });

  test("rejects oversized authored files instead of passing a skipped scan", () => {
    expect(oversized.status).toBe(1);

    expect(oversized.stdout + oversized.stderr).toContain(
      "exceeds the configured maximum"
    );
  });

  test("domain formatter and typed fixes converge without contradictory rewrites", () => {
    const formatted =
      "export const count: (values: readonly string[]) => number = (values) =>\n  values.length;\n";

    expect(passes).toEqual([
      { biome: 0, oxlint: 0, source: formatted },
      { biome: 0, oxlint: 0, source: formatted },
    ]);
  });

  test("tailwind shorthand fixes preserve vertical dividers", () => {
    const { result, source } = divider;

    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(source).toBe(dividerSource);
  });

  test("tailwind sorts cva variant objects using the project stylesheet", () => {
    expect(sorted.status).toBe(0);
    expect(sorted.stdout).toContain('small: "flex px-2"');
  });
});

const typedOxlintProbes = [
  {
    rule: "no-restricted-imports",
    invalid:
      'import { setupServer } from "msw/node";\n\nexport const server = setupServer();\n',
    valid:
      'import { createServer } from "node:http";\n\nexport const server = createServer();\n',
  },
  {
    rule: "no-restricted-globals",
    invalid: "export const current = globalThis.event;\n",
    valid: "export const read = (event: Event) => event.type;\n",
  },
  {
    rule: "no-unsafe-class-instance-assignment",
    invalid:
      'class Label { readonly value: string;\n\nconstructor(value: string) { this.value = value; } }\n\nexport const label: Label = { value: "ready" };\n',
    valid:
      'class Label { readonly value: string;\n\nconstructor(value: string) { this.value = value; } }\n\nexport const label = new Label("ready");\n',
  },
  {
    rule: "no-chained-type-assertions",
    invalid:
      "export const read = (value: number) => (value as unknown) as string;\n",
    valid: "export const read = (value: number) => value.toFixed(0);\n",
  },
  {
    rule: "no-reduce-accumulator-copy",
    invalid:
      "export const items = [1, 2].reduce<number[]>((result, value) => result.concat(value), []);\n",
    valid: "export const items = [1, 2];\n",
  },
  {
    rule: "no-unknown-type-aliases",
    invalid: "export type Payload = unknown;\n",
    valid:
      'export const isLabel = (payload: unknown): payload is string => typeof payload === "string";\n',
  },
  {
    rule: "no-widen-then-assert",
    invalid:
      'const name: unknown = "querylane";\nexport const label = name as string;\n',
    valid: 'const name = "querylane";\n\nexport const label = name;\n',
  },
];

const oxlintReportSchema = z.object({
  diagnostics: z.array(
    z.object({ code: z.string().optional(), filename: z.string() })
  ),
});

const runTypedOxlintBatch = (sources: readonly string[], status: 0 | 1) => {
  const result = spawnSync(
    nodePath.join(root, "node_modules/.bin/oxlint"),
    [
      "--config",
      "oxlint.config.ts",
      "--type-aware",
      "--deny-warnings",
      "--format",
      "json",
      ...sources,
    ],
    { cwd: root, encoding: "utf-8" }
  );

  expect(result.status, result.stdout + result.stderr).toBe(status);

  return oxlintReportSchema.parse(JSON.parse(result.stdout)).diagnostics;
};

describe("type-aware Oxlint", () => {
  const codesByRule = new Map<string, (string | undefined)[]>();

  beforeAll(() => {
    const directory = mkdtempSync(nodePath.join(root, "src", "quality-probe-"));

    const sources = typedOxlintProbes.map((probe) => ({
      ...probe,
      source: nodePath.join(directory, `${probe.rule}.unit.test.ts`),
    }));

    const paths = sources.map(({ source }) => source);

    try {
      for (const { invalid, source } of sources) {
        writeFileSync(source, invalid);
      }

      const rejected = runTypedOxlintBatch(paths, 1);

      for (const { rule, source } of sources) {
        const codes = rejected
          .filter(({ filename }) => nodePath.resolve(root, filename) === source)
          .map(({ code }) => code);

        codesByRule.set(rule, codes);
      }

      for (const { source, valid } of sources) {
        writeFileSync(source, valid);
      }

      expect(runTypedOxlintBatch(paths, 0)).toEqual([]);
    } finally {
      rmSync(directory, { recursive: true });
    }
  });

  test.each(typedOxlintProbes)(
    "enforces $rule in its own fixture",
    ({ rule }) => {
      const codes = codesByRule.get(rule) ?? [];

      expect(codes.some((code) => code?.endsWith(`(${rule})`) === true)).toBe(
        true
      );
    }
  );
});

const compileProbe = (compiler: string, source: string) => {
  const temporaryRoot = nodePath.join(root, "node_modules", ".tmp");

  mkdirSync(temporaryRoot, { recursive: true });

  const directory = mkdtempSync(nodePath.join(temporaryRoot, "quality-probe-"));
  const config = nodePath.join(directory, "tsconfig.json");

  try {
    writeFileSync(
      config,
      JSON.stringify({
        extends: nodePath.join(root, "tsconfig.strict.json"),
        compilerOptions: {
          noEmit: true,
          target: "ESNext",
          module: "ESNext",
          moduleResolution: "Bundler",
          types: ["react"],
        },
        files: [
          nodePath.join(directory, "probe.ts"),
          nodePath.join(root, "src/types/css.d.ts"),
        ],
      })
    );

    writeFileSync(nodePath.join(directory, "probe.ts"), source);

    return spawnSync(
      nodePath.join(root, "node_modules/.bin", compiler),
      ["-p", config, "--pretty", "false"],
      { cwd: root, encoding: "utf-8" }
    );
  } finally {
    rmSync(directory, { recursive: true });
  }
};

describe.each(compilers)("strict compiler contracts: %s", (compiler) => {
  let valid: ReturnType<typeof compileProbe>;
  let invalid: ReturnType<typeof compileProbe>;

  beforeAll(() => {
    valid = compileProbe(
      compiler,
      'import type { CSSProperties } from "react"; export const style: CSSProperties = {"--querylane-probe": "1px", color: "red"};'
    );

    invalid = compileProbe(
      compiler,
      'import type { CSSProperties } from "react"; export const style: CSSProperties = {querylaneInvalidProperty: "red"};'
    );
  });

  test("permits custom CSS variables without opening arbitrary CSS properties", () => {
    expect(valid.status).toBe(0);
    expect(invalid.status).toBe(2);
    expect(invalid.stdout).toContain("TS2353");
  });
});
