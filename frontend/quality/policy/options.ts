import { readFileSync } from "node:fs";
import nodePath from "node:path";
import { isDeepStrictEqual } from "node:util";
import { parse } from "yaml";
import { isRecord, isUnknownArray } from "../../src/lib/value-guards";
import { isErrorLevel } from "./boundaries";

const record = (value: unknown) => (isRecord(value) ? value : {});

const options = (rules: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(rules).flatMap(([name, value]) => {
      if (isUnknownArray(value) && value.length > 1) {
        return [[name, value.slice(1)]];
      }

      const rule = record(value);

      if (Object.hasOwn(rule, "fix")) {
        return [[name, rule]];
      }

      const { options: configured } = rule;

      return configured === undefined ? [] : [[name, configured]];
    })
  );

type Config = Record<string, unknown>;

type Rules = (config: Config) => Config;

const oxlintRules = ({ rules }: Config) => record(rules);

const biomeRules = ({ linter }: Config) => {
  const { rules } = record(linter);

  return Object.fromEntries(
    Object.entries(record(rules)).flatMap(([group, groupRules]) =>
      Object.entries(record(groupRules)).map(
        ([name, value]) => [`${group}/${name}`, value] as const
      )
    )
  );
};

const roles = ({ overrides }: Config) =>
  isUnknownArray(overrides) ? overrides.map((value) => record(value)) : [];

const overrideOptions = (config: Config, rulesFor: Rules) =>
  roles(config).flatMap((role) => {
    const rules = options(rulesFor(role));
    const { includes, files } = role;

    return Object.keys(rules).length === 0
      ? []
      : [{ scope: includes ?? files, rules }];
  });

const configuration = async (specifier: string) => {
  const loaded: unknown = await import(specifier);

  const { default: config } = record(loaded);

  return record(config);
};

const implementationRules = (shadcn: Config) => {
  const implementation = roles(shadcn).find(({ files }) =>
    isDeepStrictEqual(files, ["**/components/ui/**"])
  );

  return oxlintRules(implementation ?? {});
};

const assertPresetRole = ({
  role,
  rulesFor,
  required,
  uiRules,
}: {
  role: Config;
  rulesFor: Rules;
  required: ReadonlySet<string>;
  uiRules: Config;
}) => {
  const { files } = role;
  const implementation = isDeepStrictEqual(files, ["src/components/ui/**"]);
  const entries = Object.entries(rulesFor(role));

  for (const [name, value] of entries) {
    if (!required.has(name) || isErrorLevel(value)) {
      continue;
    }

    if (!(implementation && uiRules[name] === "off")) {
      throw new Error(`Ultracite rule weakened by override: ${name}`);
    }
  }
};

const assertPreset = (
  config: Config,
  rulesFor: Rules,
  { presets, uiRules = {} }: { presets: Config[]; uiRules?: Config }
) => {
  const required = new Set(
    presets.flatMap((preset) =>
      Object.entries(rulesFor(preset)).flatMap(([name, value]) =>
        isErrorLevel(value) ? [name] : []
      )
    )
  );

  const configured = rulesFor(config);

  for (const name of required) {
    if (!isErrorLevel(configured[name])) {
      throw new Error(`Ultracite requires an error: ${name}`);
    }
  }

  for (const role of roles(config)) {
    assertPresetRole({ role, rulesFor, required, uiRules });
  }

  return required.size;
};

const ultraciteCoverage = async (biome: Config, oxlint: Config) => {
  const [core, react, shadcn, biomeCore, biomeReact, playwright] =
    await Promise.all([
      configuration("ultracite/oxlint/core"),
      configuration("ultracite/oxlint/react"),
      configuration("ultracite/oxlint/shadcn"),
      configuration("ultracite/biome/core"),
      configuration("ultracite/biome/react"),
      configuration("ultracite/biome/playwright"),
    ]);

  return {
    biome: assertPreset(biome, biomeRules, {
      presets: [
        biomeCore,
        biomeReact,
        { linter: { rules: { performance: { noJsxPropsBind: "error" } } } },
      ],
    }),
    oxlint: assertPreset(oxlint, oxlintRules, {
      presets: [core, react, shadcn],
      uiRules: implementationRules(shadcn),
    }),
    playwright: assertPreset(biome, biomeRules, { presets: [playwright] }),
  };
};

const jsonFile = (root: string, name: string) => {
  const parsed: unknown = JSON.parse(
    readFileSync(nodePath.join(root, name), "utf-8")
  );

  return parsed;
};

const currentOptions = async (root: string) => {
  const [biome, oxlint, doctor] = await Promise.all([
    configuration(nodePath.join(root, "biome.jsonc")),
    configuration(nodePath.join(root, "oxlint.config.ts")),
    configuration(nodePath.join(root, "doctor.config.ts")),
  ]);

  const { scripts } = record(jsonFile(root, "package.json"));
  const { root: biomeRoot, assist, javascript, json } = biome;
  const { globals: javascriptGlobals } = record(javascript);
  const { assist: jsonAssist } = record(json);
  const { settings } = oxlint;
  const { surfaces } = doctor;
  const rules = oxlintRules(oxlint);

  const snapshot = {
    ultracite: await ultraciteCoverage(biome, oxlint),
    biome: {
      root: biomeRoot,
      javascriptGlobals,
      rules: options(biomeRules(biome)),
      overrides: overrideOptions(biome, biomeRules),
      assist,
      jsonAssist,
    },
    oxlint: {
      rules: options(rules),
      cloudflareRules: Object.fromEntries(
        Object.entries(rules).filter(([name]) => name.startsWith("quality/"))
      ),
      overrides: overrideOptions(oxlint, oxlintRules),
      settings,
    },
    doctor: { surfaces },
    entrypoints: record(scripts),
    tasks: record(
      parse(readFileSync(nodePath.join(root, "Taskfile.yaml"), "utf-8"))
    ),
  };

  return snapshot;
};

const assertReviewedQualityOptions = async (root: string) => {
  const expected = jsonFile(root, "quality/rule-options.json");

  if (!isDeepStrictEqual(expected, await currentOptions(root))) {
    throw new Error(
      "Reviewed quality options changed; compare quality/policy/options.ts output with quality/rule-options.json and review the policy change."
    );
  }
};

if (import.meta.main) {
  console.log(
    JSON.stringify(
      await currentOptions(nodePath.resolve(import.meta.dirname, "../..")),
      null,
      2
    )
  );
}

export { assertReviewedQualityOptions };
