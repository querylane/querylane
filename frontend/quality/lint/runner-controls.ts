import type { Context, Node, Rule } from "./syntax.ts";
import { accessedName, propertyName } from "./syntax.ts";
import {
  importsRegistration,
  isRunnerModule,
  runnerRegistrations,
} from "./test-boundaries.ts";
import { projectPath, testFile, testSupport } from "./test-paths.ts";

const rstestControls = new Set(["rs", "rstest"]);

const importsRstestControls = (specifier: Node) =>
  specifier.type !== "ImportSpecifier" ||
  (specifier.importKind !== "type" &&
    rstestControls.has(propertyName(specifier.imported) ?? ""));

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
    const reject = (node: Node) => {
      context.report({ node, messageId: "doubles" });
    };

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

const hasRunnerOptions = (argument: Node) =>
  argument.type === "ObjectExpression" &&
  argument.properties.some(
    (property) =>
      property.type === "Property" &&
      runnerOptions.has(accessedName(property.key, property.computed) ?? "")
  );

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

type RunnerBinding = "registration" | "context" | "for" | "each";

const parametersFor = (node: Extract<Node, { type: "MemberExpression" }>) => {
  const name = accessedName(node.property, node.computed);

  return name === "for" || name === "each" ? name : undefined;
};

const runnerReference = (node: Node) => {
  let root = node;
  let parameterization: "each" | "for" | undefined;

  while (
    root.type === "MemberExpression" ||
    root.type === "CallExpression" ||
    root.type === "TaggedTemplateExpression"
  ) {
    if (root.type === "MemberExpression") {
      parameterization = parametersFor(root) ?? parameterization;

      root = root.object;
    } else {
      root = root.type === "CallExpression" ? root.callee : root.tag;
    }
  }

  return { root, parameterization };
};

const checkRunnerPattern = (
  context: Context,
  binding: Extract<Node, { type: "ObjectPattern" }>
) => {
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
};

const createRunnerTracker = (context: Context) => {
  const references = new WeakMap<Node, RunnerBinding>();

  const lookup = (node: Node) => {
    const { root, parameterization } = runnerReference(node);

    const binding =
      references.get(root) ??
      (runnerRegistrations.has(propertyName(root) ?? "")
        ? "registration"
        : undefined);

    return binding === "registration" ? (parameterization ?? binding) : binding;
  };

  const bind = (
    declaration: Node,
    binding: Node | undefined,
    kind: RunnerBinding
  ) => {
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
  };

  return { bind, lookup };
};

type Call = Extract<Node, { type: "CallExpression" }>;

const runnerCallback = (node: Call) =>
  node.arguments.find(
    (
      argument
    ): argument is Extract<
      Call["arguments"][number],
      { type: "ArrowFunctionExpression" | "FunctionExpression" }
    > =>
      argument.type === "ArrowFunctionExpression" ||
      argument.type === "FunctionExpression"
  );

const hasPositionalTimeout = (node: Call) => {
  const [, callback, timeout] = node.arguments;

  return (
    timeout !== undefined &&
    (callback?.type === "ArrowFunctionExpression" ||
      callback?.type === "FunctionExpression" ||
      (timeout.type === "Literal" && typeof timeout.value === "number"))
  );
};

const overridesRunner = (node: Call, playwright: boolean) => {
  const { callee } = node;

  const configuresSuite =
    callee.type === "MemberExpression" &&
    accessedName(callee.property, callee.computed) === "configure";

  return (
    configuresSuite ||
    node.arguments.some(hasRunnerOptions) ||
    (!playwright && hasPositionalTimeout(node))
  );
};

const testContext = (
  callback: NonNullable<ReturnType<typeof runnerCallback>>,
  binding: RunnerBinding,
  playwright: boolean
) => {
  const index = playwright || binding === "for" ? 1 : 0;

  return binding === "each" ? undefined : callback.params[index];
};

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

        const binding = runner.lookup(callee);

        if (!binding || binding === "context") {
          return;
        }

        const callback = runnerCallback(node);

        if (callback) {
          runner.bind(
            callback,
            testContext(callback, binding, playwright),
            "context"
          );
        }

        if (overridesRunner(node, playwright)) {
          context.report({ node, messageId: "override" });
        }
      },
    };
  },
};

export { noRstestDoubles, noRunnerOverrides };
