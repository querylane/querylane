import { globSync, readFileSync } from "node:fs";
import nodePath from "node:path";
import { isRecord } from "../../src/lib/value-guards";

const REPLACED_PACKAGES = [
  "cmdk",
  "react-resizable-panels",
  "sonner",
  "next-themes",
];

const REQUIRED_PACKAGES = {
  "@base-ui/react": "1.9.0",
  "@ui-sdk/react": "0.1.0-beta.13",
  "@ui-sdk/core": "0.1.0-beta.13",
};

const BASE_UI_FOUNDATIONS = [
  "src/components/ui/buttons/button.tsx",
  "src/components/ui/forms/input.tsx",
  "src/components/ui/overlays/dialog/dialog.tsx",
  "src/components/ui/forms/select/select.tsx",
  "src/components/ui/overlays/popover.tsx",
  "src/components/ui/layout/tabs.tsx",
  "src/components/ui/forms/checkbox.tsx",
  "src/components/ui/forms/switch.tsx",
];

const referencesPackage = (source: string, name: string) =>
  [`"${name}"`, `"${name}/`, `'${name}'`, `'${name}/`].some((specifier) =>
    source.includes(specifier)
  );

const sourceViolations = (files: ReadonlyMap<string, string>) => {
  const violations: string[] = [];

  for (const [path, source] of files) {
    for (const name of REPLACED_PACKAGES) {
      if (referencesPackage(source, name)) {
        violations.push(`${path} still references ${name}`);
      }
    }
  }

  return violations;
};

const foundationViolations = (files: ReadonlyMap<string, string>) => {
  const violations: string[] = [];

  for (const path of BASE_UI_FOUNDATIONS) {
    const source = files.get(path);

    if (source === undefined) {
      violations.push(`Missing Base UI foundation: ${path}`);
    } else if (!referencesPackage(source, "@base-ui/react")) {
      violations.push(`${path} must keep Base UI as its foundation`);
    }
  }

  return violations;
};

const migrationViolations = (
  manifest: unknown,
  files: ReadonlyMap<string, string>
) => {
  const violations: string[] = [];

  const { dependencies: packages } = isRecord(manifest) ? manifest : {};
  const dependencies = isRecord(packages) ? packages : {};

  for (const [name, version] of Object.entries(REQUIRED_PACKAGES)) {
    if (dependencies[name] !== version) {
      violations.push(`${name} must be pinned to ${version}`);
    }
  }

  for (const name of REPLACED_PACKAGES) {
    if (name in dependencies) {
      violations.push(`Remove replaced dependency ${name}`);
    }
  }

  violations.push(...sourceViolations(files), ...foundationViolations(files));

  return violations;
};

if (import.meta.main) {
  const root = nodePath.resolve(import.meta.dirname, "../..");

  const manifest: unknown = JSON.parse(
    readFileSync(nodePath.resolve(root, "package.json"), "utf-8")
  );

  const files = new Map(
    globSync("src/**/*.{ts,tsx}", { cwd: root }).map((path) => [
      path.replaceAll(nodePath.sep, "/"),
      readFileSync(nodePath.resolve(root, path), "utf-8"),
    ])
  );

  const violations = migrationViolations(manifest, files);

  if (violations.length > 0) {
    throw new Error(violations.join("\n"));
  }

  console.log(
    "Base UI foundations and UI SDK enhancement pins are consistent."
  );
}

export { BASE_UI_FOUNDATIONS, migrationViolations };
