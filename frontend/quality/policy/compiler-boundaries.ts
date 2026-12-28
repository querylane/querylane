import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";
import nodePath from "node:path";
import {
  artifactDirectories,
  generatedScopes,
  recordAt,
  recordSchema,
  SCOPED_PATTERN,
  strings,
} from "./config-values";

const trueCompilerOptions = [
  "strict",
  "alwaysStrict",
  "exactOptionalPropertyTypes",
  "forceConsistentCasingInFileNames",
  "noEmitOnError",
  "noFallthroughCasesInSwitch",
  "noImplicitAny",
  "noImplicitOverride",
  "noImplicitReturns",
  "noImplicitThis",
  "noPropertyAccessFromIndexSignature",
  "noUncheckedIndexedAccess",
  "noUncheckedSideEffectImports",
  "noUnusedLocals",
  "noUnusedParameters",
  "strictBindCallApply",
  "strictBuiltinIteratorReturn",
  "strictFunctionTypes",
  "strictNullChecks",
  "strictPropertyInitialization",
  "useUnknownInCatchVariables",
  "isolatedModules",
  "verbatimModuleSyntax",
];

const falseCompilerOptions = [
  "allowUnreachableCode",
  "allowUnusedLabels",
  "noCheck",
];

const toolConfigIncludes = ["*.ts", "*.mts", "*.cts", "*.js", "*.mjs", "*.cjs"];

const compilerProjects = [
  {
    name: "tsconfig.json",
    includes: [
      "src",
      ...toolConfigIncludes,
      "e2e",
      "quality",
      "public/**/*.js",
    ],
    excludes: ["opensrc"],
    checkJs: true,
  },
  {
    name: "tsconfig.node.json",
    includes: [
      ...toolConfigIncludes,
      "src/import-meta-env.d.ts",
      "package.json",
      "e2e",
      "quality",
    ],
    excludes: ["src/components/ui"],
    checkJs: true,
  },
  {
    name: "tsconfig.browser-js.json",
    includes: ["public/**/*.js"],
    excludes: [],
    checkJs: true,
  },
  {
    name: "tsconfig.ui.json",
    includes: ["src/components/ui", "src/types/css.d.ts"],
    excludes: [
      "src/**/*.test.ts",
      "src/**/*.test.tsx",
      "src/**/*.spec.ts",
      "src/**/*.spec.tsx",
    ],
    checkJs: false,
  },
  {
    name: "tsconfig.declarations.json",
    includes: [
      "quality/performance/perf-budgets.ts",
      "src/lib/value-guards.ts",
    ],
    excludes: ["src/components/ui"],
    checkJs: false,
  },
  {
    name: "tsconfig.authored-declarations.json",
    includes: [],
    excludes: [],
    checkJs: false,
    requiredFiles: ["src/import-meta-env.d.ts", "src/types/css.d.ts"],
  },
];

const assertCompilerCoverage = (
  project: (typeof compilerProjects)[number],
  config: Record<string, unknown>
) => {
  const { include, exclude, files: resolvedFiles } = config;
  const includes = new Set(strings(include));
  const approved = new Set(project.excludes);

  const files = new Set(
    strings(resolvedFiles).map((file) => file.replace(SCOPED_PATTERN, ""))
  );

  const requiredFiles = "requiredFiles" in project ? project.requiredFiles : [];

  if (
    project.includes.some((pattern) => !includes.has(pattern)) ||
    requiredFiles.some((file) => !files.has(file)) ||
    strings(exclude).some((pattern) => !approved.has(pattern))
  ) {
    throw new Error(`Compiler coverage is not enforced: ${project.name}`);
  }
};

const assertCompiler = (
  root: string,
  project: (typeof compilerProjects)[number]
) => {
  const result = spawnSync(
    nodePath.join(root, "node_modules/.bin/tsc"),
    ["-p", nodePath.join(root, project.name), "--showConfig"],
    { cwd: root, encoding: "utf-8" }
  );

  if (result.status !== 0) {
    throw new Error(
      `Cannot inspect compiler project ${project.name}: ${result.stdout}${result.stderr}`
    );
  }

  const parsed: unknown = JSON.parse(result.stdout);
  const resolved = recordSchema.parse(parsed);

  assertCompilerCoverage(project, resolved);

  if (project.name === "tsconfig.authored-declarations.json") {
    assertAuthoredDeclarationCoverage(root, resolved);
  }

  const options = recordAt(resolved, "compilerOptions");

  assertDeclarationCompleteness(project.name, options);

  const requiredTrue = project.checkJs
    ? [...trueCompilerOptions, "checkJs"]
    : trueCompilerOptions;

  for (const option of requiredTrue) {
    if (options[option] !== true) {
      throw new Error(
        `Compiler contract is not enforced: ${project.name}/${option}`
      );
    }
  }

  for (const option of falseCompilerOptions) {
    if (options[option] !== false) {
      throw new Error(
        `Compiler contract is not enforced: ${project.name}/${option}`
      );
    }
  }
};

const assertAuthoredDeclarationCoverage = (
  root: string,
  config: Record<string, unknown>
) => {
  const { files: resolvedFiles } = config;

  const roots = new Set(
    strings(resolvedFiles).map((file) => file.replace(SCOPED_PATTERN, ""))
  );

  const declarations = globSync("**/*.d.{ts,mts,cts}", {
    cwd: root,
    exclude: [
      ...artifactDirectories.map((directory) => `**/${directory}/**`),
      ...generatedScopes,
    ],
  });

  for (const file of declarations) {
    if (!roots.has(file)) {
      throw new Error(`Authored declaration coverage is not enforced: ${file}`);
    }
  }
};

const assertDeclarationCompleteness = (
  projectName: string,
  options: Record<string, unknown>
) => {
  const { skipLibCheck } = options;

  if (
    (projectName === "tsconfig.authored-declarations.json" ||
      projectName === "tsconfig.browser-js.json") &&
    skipLibCheck !== false
  ) {
    throw new Error("Authored declarations must be checked completely");
  }
};

const assertCompilerBoundaries = (root: string) => {
  for (const project of compilerProjects) {
    assertCompiler(root, project);
  }

  return new Set(trueCompilerOptions);
};

export { assertCompilerBoundaries };
