import { matchesGlob, relative, resolve } from "node:path";
import type { RuleTester } from "oxlint/plugins-dev";
import { collectedTests } from "./test-patterns.ts";

type Rule = Extract<Parameters<RuleTester["run"]>[1], { create: unknown }>;
type Context = Parameters<Rule["create"]>[0];
type Node = Parameters<Context["sourceCode"]["getScope"]>[0];
const memoNames = new Set(["memo", "useMemo", "useCallback"]);

function propertyName(node: Node) {
  if (node.type === "Identifier") {
    return node.name;
  }
  return node.type === "Literal" && typeof node.value === "string"
    ? node.value
    : undefined;
}

function accessedName(node: Node, computed: boolean) {
  return computed && node.type !== "Literal" ? undefined : propertyName(node);
}

function isMemoAccess(node: Node, computed: boolean) {
  const name = accessedName(node, computed);
  return (computed && name === undefined) || memoNames.has(name ?? "");
}

function namespaceDefinition(node: Node, context: Context, seen: Set<Node>) {
  if (node.type !== "Identifier") {
    return false;
  }
  let scope: ReturnType<Context["sourceCode"]["getScope"]> | null =
    context.sourceCode.getScope(node);
  while (scope) {
    const variable = scope.set.get(node.name);
    if (variable) {
      return variable.defs.some((definition) => {
        const declaration = definition.parent;
        if (definition.type === "ImportBinding") {
          return (
            declaration?.type === "ImportDeclaration" &&
            declaration.source.value === "react" &&
            (definition.node.type === "ImportDefaultSpecifier" ||
              definition.node.type === "ImportNamespaceSpecifier")
          );
        }
        return (
          definition.node.type === "VariableDeclarator" &&
          definition.node.init !== null &&
          isReactNamespace(definition.node.init, context, seen)
        );
      });
    }
    scope = scope.upper;
  }
  return false;
}

const isReactNamespace: (
  node: Node,
  context: Context,
  seen?: Set<Node>
) => boolean = (node, context, seen = new Set<Node>()) => {
  let current = node;
  while (current.type === "AwaitExpression") {
    current = current.argument;
  }
  if (seen.has(current)) {
    return false;
  }
  seen.add(current);
  if (current.type === "ImportExpression") {
    return (
      current.source.type === "Literal" && current.source.value === "react"
    );
  }
  return namespaceDefinition(current, context, seen);
};

const noManualMemoization: Rule = {
  meta: {
    type: "problem",
    docs: {
      description: "Let React Compiler own memoization.",
    },
    schema: [],
    messages: {
      compiler:
        "React Compiler owns memoization; do not import or access memo, useMemo, or useCallback.",
    },
  },
  create(context) {
    return {
      ImportDeclaration: (node) => {
        if (node.source.value !== "react" || node.importKind === "type") {
          return;
        }
        for (const specifier of node.specifiers) {
          if (
            specifier.type === "ImportSpecifier" &&
            specifier.importKind !== "type" &&
            memoNames.has(propertyName(specifier.imported) ?? "")
          ) {
            context.report({ node: specifier, messageId: "compiler" });
          }
        }
      },
      MemberExpression: (node) => {
        if (!isReactNamespace(node.object, context)) {
          return;
        }
        if (isMemoAccess(node.property, node.computed)) {
          context.report({ node, messageId: "compiler" });
        }
      },
      VariableDeclarator: (node) => {
        if (
          node.id.type !== "ObjectPattern" ||
          node.init === null ||
          !isReactNamespace(node.init, context)
        ) {
          return;
        }
        for (const property of node.id.properties) {
          if (
            property.type === "Property" &&
            isMemoAccess(property.key, property.computed)
          ) {
            context.report({ node: property, messageId: "compiler" });
          }
        }
      },
    };
  },
};

const testFile = /\.(?:test|spec|unit|integration|browser|e2e)\.[cm]?[jt]sx?$/u;
const testSupport =
  /(?:^|\/)(?:test|test-support|e2e)\/|\.(?:test|spec|test-utils|fixture)(?:\.[cm]?[jt]sx?)?$/u;

const frontendDirectory = /^frontend\//u;

function projectPath(context: Context) {
  const filename = resolve(context.cwd, context.filename);
  return relative(context.cwd, filename)
    .replaceAll("\\", "/")
    .replace(frontendDirectory, "");
}

const runnerRegistrations = new Set(["test", "it", "describe"]);
function isRunnerModule(source: string) {
  return (
    source === "@rstest/core" ||
    source === "playwright/test" ||
    source === "@playwright/test" ||
    source.endsWith("/browser.test-utils")
  );
}

function importsRegistration(specifier: Node) {
  return (
    specifier.type === "ImportSpecifier" &&
    specifier.importKind !== "type" &&
    runnerRegistrations.has(propertyName(specifier.imported) ?? "")
  );
}

const testBoundaries: Rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      uncollected:
        "No runner collects this file. Use .unit.test.ts(x) under src or scripts, .integration.test.ts(x) or .browser.test.ts(x) under src, or .e2e.test.ts in a Playwright project.",
      dependency:
        "Production modules must not depend on tests, fixtures, or test helpers.",
    },
  },
  create(context) {
    const file = projectPath(context);
    if (testFile.test(file)) {
      return {
        Program: (node) => {
          if (collectedTests.every((pattern) => !matchesGlob(file, pattern))) {
            context.report({ node, messageId: "uncollected" });
          }
        },
      };
    }
    const production = file.startsWith("src/") && !testSupport.test(file);
    function checkSource(source: Node | null) {
      if (
        production &&
        source?.type === "Literal" &&
        typeof source.value === "string" &&
        testSupport.test(source.value)
      ) {
        context.report({ node: source, messageId: "dependency" });
      }
    }
    return {
      ImportDeclaration: (node) => {
        if (
          !(
            file.endsWith(".test-utils.ts") || file.endsWith(".test-utils.tsx")
          ) &&
          node.importKind !== "type" &&
          isRunnerModule(node.source.value) &&
          node.specifiers.some(importsRegistration)
        ) {
          context.report({ node, messageId: "uncollected" });
        }
        checkSource(node.source);
      },
      ImportExpression: (node) => {
        checkSource(node.source);
      },
      ExportAllDeclaration: (node) => {
        checkSource(node.source);
      },
      ExportNamedDeclaration: (node) => {
        checkSource(node.source);
      },
    };
  },
};

const rstestControls = new Set(["rs", "rstest"]);
function importsRstestControls(specifier: Node) {
  return (
    specifier.type !== "ImportSpecifier" ||
    (specifier.importKind !== "type" &&
      rstestControls.has(propertyName(specifier.imported) ?? ""))
  );
}

const noRstestDoubles: Rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      doubles:
        "Import named Rstest assertions and lifecycle hooks, not mock controls. Exercise the real dependency; use the loopback HTTP fixture for RPCs.",
    },
  },
  create(context) {
    function reject(node: Node) {
      context.report({ node, messageId: "doubles" });
    }
    return {
      ImportDeclaration: (node) => {
        if (
          node.source.value !== "@rstest/core" ||
          node.importKind === "type"
        ) {
          return;
        }
        for (const specifier of node.specifiers) {
          if (importsRstestControls(specifier)) {
            reject(specifier);
          }
        }
      },
      ImportExpression: (node) => {
        if (propertyName(node.source) === "@rstest/core") {
          reject(node);
        }
      },
      ExportAllDeclaration: (node) => {
        if (
          node.source.value === "@rstest/core" &&
          node.exportKind !== "type"
        ) {
          reject(node);
        }
      },
      ExportNamedDeclaration: (node) => {
        if (
          node.source?.value === "@rstest/core" &&
          node.exportKind !== "type" &&
          node.specifiers.some((specifier) =>
            rstestControls.has(propertyName(specifier.local) ?? "")
          )
        ) {
          reject(node);
        }
      },
    };
  },
};

const runnerOptions = new Set([
  "retry",
  "retries",
  "timeout",
  "actionTimeout",
  "navigationTimeout",
]);

function hasRunnerOptions(argument: Node) {
  return (
    argument.type === "ObjectExpression" &&
    argument.properties.some(
      (property) =>
        property.type === "Property" &&
        runnerOptions.has(accessedName(property.key, property.computed) ?? "")
    )
  );
}

const bypassMethods = new Set([
  "fail",
  "fails",
  "fixme",
  "only",
  "runIf",
  "skip",
  "skipIf",
  "todo",
]);
const timeoutMethods = new Set([
  "setDefaultNavigationTimeout",
  "setDefaultTimeout",
  "setTimeout",
  "slow",
]);

function runnerRoot(node: Node) {
  let current = node;
  while (
    current.type === "MemberExpression" ||
    current.type === "CallExpression"
  ) {
    current =
      current.type === "MemberExpression" ? current.object : current.callee;
  }
  return current;
}

type RunnerBinding = "registration" | "context";

function checkRunnerPattern(
  context: Context,
  binding: Extract<Node, { type: "ObjectPattern" }>
) {
  for (const part of binding.properties) {
    if (part.type !== "Property") {
      continue;
    }
    const method = accessedName(part.key, part.computed) ?? "";
    if (bypassMethods.has(method)) {
      context.report({ node: part, messageId: "bypass" });
    } else if (timeoutMethods.has(method)) {
      context.report({ node: part, messageId: "override" });
    }
  }
}

function createRunnerTracker(context: Context) {
  const references = new WeakMap<Node, RunnerBinding>();
  function lookup(node: Node) {
    const root = runnerRoot(node);
    return (
      references.get(root) ??
      (runnerRegistrations.has(propertyName(root) ?? "")
        ? "registration"
        : undefined)
    );
  }
  function bind(
    declaration: Node,
    binding: Node | undefined,
    kind: RunnerBinding
  ) {
    if (binding?.type === "ObjectPattern") {
      checkRunnerPattern(context, binding);
      return;
    }
    if (binding?.type !== "Identifier") {
      return;
    }
    const variable = context.sourceCode
      .getDeclaredVariables(declaration)
      .find(({ name }) => name === binding.name);
    if (!variable) {
      return;
    }
    for (const ref of variable.references) {
      references.set(ref.identifier, kind);
    }
  }
  return { bind, lookup };
}

type Call = Extract<Node, { type: "CallExpression" }>;

function runnerCallback(node: Call) {
  for (const argument of node.arguments) {
    if (
      argument.type === "ArrowFunctionExpression" ||
      argument.type === "FunctionExpression"
    ) {
      return argument;
    }
  }
  return undefined;
}

function hasPositionalTimeout(node: Call) {
  const [, callback, timeout] = node.arguments;
  return (
    timeout !== undefined &&
    (callback?.type === "ArrowFunctionExpression" ||
      callback?.type === "FunctionExpression" ||
      (timeout.type === "Literal" && typeof timeout.value === "number"))
  );
}

function overridesRunner(node: Call, playwright: boolean) {
  const { callee } = node;
  const configuresSuite =
    callee.type === "MemberExpression" &&
    accessedName(callee.property, callee.computed) === "configure";
  return (
    configuresSuite ||
    node.arguments.some(hasRunnerOptions) ||
    (!playwright && hasPositionalTimeout(node))
  );
}

const noRunnerOverrides: Rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      bypass:
        "Run the full suite. Do not skip, focus, or mark failing assertions as expected failures.",
      override:
        "Keep retries and timeouts in the runner config. Wait for the actual UI or RPC signal instead.",
    },
  },
  create(context) {
    const file = projectPath(context);
    if (!(testFile.test(file) || testSupport.test(file))) {
      return {};
    }
    const playwright = file.startsWith("e2e/");
    const runner = createRunnerTracker(context);
    return {
      ImportDeclaration: (node) => {
        if (node.importKind === "type" || !isRunnerModule(node.source.value)) {
          return;
        }
        for (const specifier of node.specifiers) {
          if (importsRegistration(specifier)) {
            runner.bind(node, specifier.local, "registration");
          }
        }
      },
      VariableDeclarator: (node) => {
        const kind = node.init && runner.lookup(node.init);
        if (kind) {
          runner.bind(node, node.id, kind);
        }
      },
      MemberExpression: (node) => {
        const method = accessedName(node.property, node.computed) ?? "";
        if (bypassMethods.has(method) && runner.lookup(node.object)) {
          context.report({ node, messageId: "bypass" });
        }
        if (
          timeoutMethods.has(method) &&
          (playwright || runner.lookup(node.object))
        ) {
          context.report({ node, messageId: "override" });
        }
      },
      CallExpression: (node) => {
        const { callee } = node;
        if (runner.lookup(callee) !== "registration") {
          return;
        }
        const callback = runnerCallback(node);
        if (callee.type === "Identifier" && callback) {
          runner.bind(callback, callback.params[playwright ? 1 : 0], "context");
        }
        if (overridesRunner(node, playwright)) {
          context.report({ node, messageId: "override" });
        }
      },
    };
  },
};

export default {
  meta: { name: "querylane" },
  rules: {
    "no-manual-memoization": noManualMemoization,
    "no-rstest-doubles": noRstestDoubles,
    "no-runner-overrides": noRunnerOverrides,
    "test-boundaries": testBoundaries,
  },
};
