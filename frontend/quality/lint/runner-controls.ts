import {
  accessedName,
  type Context,
  type Node,
  propertyName,
  type Rule,
} from "./syntax.ts";
import {
  importsRegistration,
  isRunnerModule,
  runnerRegistrations,
} from "./test-boundaries.ts";
import { projectPath, testFile, testSupport } from "./test-paths.ts";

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

export { noRstestDoubles, noRunnerOverrides };
