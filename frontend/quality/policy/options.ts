import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { parse } from "yaml";
import { isRecord, isUnknownArray } from "../../src/lib/value-guards";
import { isErrorLevel } from "./boundaries";

function record(value: unknown) {
  return isRecord(value) ? value : {};
}

function options(rules: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(rules).flatMap(([name, value]) => {
      if (isUnknownArray(value) && value.length > 1) {
        return [[name, value.slice(1)]];
      }

      const configured = record(value)["options"];

      return configured === undefined ? [] : [[name, configured]];
    })
  );
}

function biomeOptions(config: Record<string, unknown>) {
  const groups = record(record(config["linter"])["rules"]);

  return Object.fromEntries(
    Object.entries(groups).flatMap(([group, rules]) =>
      Object.entries(options(record(rules))).map(([rule, value]) => [
        `${group}/${rule}`,
        value,
      ])
    )
  );
}

function overrides(config: Record<string, unknown>, biome: boolean) {
  const values = config["overrides"];

  return (isUnknownArray(values) ? values : []).flatMap((value) => {
    const role = record(value);
    const rules = biome ? biomeOptions(role) : options(record(role["rules"]));

    return Object.keys(rules).length === 0
      ? []
      : [{ scope: role[biome ? "includes" : "files"], rules }];
  });
}

async function configuration(specifier: string) {
  const loaded: unknown = await import(specifier);

  return record(record(loaded)["default"]);
}

function biomeRules(config: Record<string, unknown>) {
  const groups = record(record(config["linter"])["rules"]);

  return Object.fromEntries(
    Object.entries(groups).flatMap(([group, rules]) =>
      Object.entries(record(rules)).map(
        ([name, value]) => [`${group}/${name}`, value] as const
      )
    )
  );
}

function presetCoverage(
  configured: Record<string, unknown>,
  presets: Record<string, unknown>[]
) {
  const required = new Set(
    presets.flatMap((preset) =>
      Object.keys(preset).filter((name) => isErrorLevel(preset[name]))
    )
  );

  return {
    errors: required.size,
    conflicts: [...required]
      .filter((name) => !isErrorLevel(configured[name]))
      .toSorted(),
  };
}

async function ultraciteCoverage(
  biome: Record<string, unknown>,
  oxlintRules: Record<string, unknown>
) {
  const [core, react, shadcn, biomeCore, biomeReact] = await Promise.all([
    configuration("ultracite/oxlint/core"),
    configuration("ultracite/oxlint/react"),
    configuration("ultracite/oxlint/shadcn"),
    configuration("ultracite/biome/core"),
    configuration("ultracite/biome/react"),
  ]);

  return {
    biome: presetCoverage(biomeRules(biome), [
      biomeRules(biomeCore),
      biomeRules(biomeReact),
    ]),
    oxlint: presetCoverage(
      oxlintRules,
      [core, react, shadcn].map((preset) => record(preset["rules"]))
    ),
  };
}

function jsonFile(root: string, name: string) {
  const parsed: unknown = JSON.parse(readFileSync(join(root, name), "utf8"));

  return parsed;
}

async function currentOptions(root: string) {
  const [biome, oxlint, doctor] = await Promise.all([
    configuration(join(root, "biome.jsonc")),
    configuration(join(root, "oxlint.config.ts")),
    configuration(join(root, "doctor.config.ts")),
  ]);

  const scripts = record(record(jsonFile(root, "package.json"))["scripts"]);
  const oxlintRules = record(oxlint["rules"]);

  const snapshot = {
    ultracite: await ultraciteCoverage(biome, oxlintRules),
    biome: {
      root: biome["root"],
      rules: biomeOptions(biome),
      overrides: overrides(biome, true),
      assist: biome["assist"],
      jsonAssist: record(biome["json"])["assist"],
    },
    oxlint: {
      rules: options(oxlintRules),
      cloudflareRules: Object.fromEntries(
        Object.entries(oxlintRules).filter(([name]) =>
          name.startsWith("quality/")
        )
      ),
      overrides: overrides(oxlint, false),
      settings: oxlint["settings"],
    },
    doctor: { surfaces: doctor["surfaces"] },
    entrypoints: scripts,
    tasks: record(parse(readFileSync(join(root, "Taskfile.yaml"), "utf8"))),
  };

  return snapshot;
}

async function assertReviewedQualityOptions(root: string) {
  const expected = jsonFile(root, "quality/rule-options.json");

  if (!isDeepStrictEqual(expected, await currentOptions(root))) {
    throw new Error(
      "Reviewed quality options changed; compare quality/policy/options.ts output with quality/rule-options.json and review the policy change."
    );
  }
}

if (import.meta.main) {
  console.log(
    JSON.stringify(
      await currentOptions(resolve(import.meta.dirname, "../..")),
      null,
      2
    )
  );
}

export { assertReviewedQualityOptions };
