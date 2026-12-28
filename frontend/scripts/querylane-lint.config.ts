import { dirname, resolve } from "node:path";
import type { RuleTester } from "oxlint/plugins-dev";

type Rule = Extract<Parameters<RuleTester["run"]>[1], { create: unknown }>;
type Context = Parameters<Rule["create"]>[0];
type Node = Parameters<Context["sourceCode"]["getScope"]>[0];
const memoNames = new Set(["memo", "useMemo", "useCallback"]);

function propertyName(node: Node): string | undefined {
  if (node.type === "Identifier") {
    return node.name;
  }
  return node.type === "Literal" && typeof node.value === "string"
    ? node.value
    : undefined;
}

function accessedName(node: Node, computed: boolean): string | undefined {
  return computed && node.type !== "Literal" ? undefined : propertyName(node);
}

function isMemoAccess(node: Node, computed: boolean): boolean {
  const name = accessedName(node, computed);
  return (computed && name === undefined) || memoNames.has(name ?? "");
}

function namespaceDefinition(
  node: Node,
  context: Context,
  seen: Set<Node>
): boolean {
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

function isReactNamespace(
  node: Node,
  context: Context,
  seen = new Set<Node>()
): boolean {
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
}

const noManualMemoization: Rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Let React Compiler own memoization, without banning namespace-based test mocks.",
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

const fixturePath = resolve(import.meta.dirname, "../e2e/tests/base");
const moduleExtension = /\.[jt]s$/u;
const locatorMatchers = new Map([
  ["isChecked", "toBeChecked"],
  ["isDisabled", "toBeDisabled"],
  ["isEditable", "toBeEditable"],
  ["isEnabled", "toBeEnabled"],
  ["isHidden", "toBeHidden"],
  ["isVisible", "toBeVisible"],
]);

function memberNamed(object: Node, name: string) {
  const { parent } = object;
  return parent?.type === "MemberExpression" &&
    parent.object === object &&
    accessedName(parent.property, parent.computed) === name
    ? parent
    : undefined;
}

function checkFixtureAssertion(context: Context, reference: Node) {
  const callee = memberNamed(reference, "soft") ?? reference;
  const assertion = callee.parent;
  if (assertion?.type !== "CallExpression" || assertion.callee !== callee) {
    return;
  }
  const [actual] = assertion.arguments;
  if (actual?.type !== "AwaitExpression") {
    return;
  }
  const read = actual.argument;
  if (
    read.type !== "CallExpression" ||
    read.arguments.length > 0 ||
    read.callee.type !== "MemberExpression"
  ) {
    return;
  }
  const { property, computed } = read.callee;
  const matcher = locatorMatchers.get(accessedName(property, computed) ?? "");
  if (matcher !== undefined) {
    context.report({ node: actual, messageId: "retry", data: { matcher } });
  }
}

function checkFixtureImport(context: Context, specifier: Node) {
  const namespace = specifier.type === "ImportNamespaceSpecifier";
  if (
    !namespace &&
    (specifier.type !== "ImportSpecifier" ||
      propertyName(specifier.imported) !== "expect")
  ) {
    return;
  }
  const [binding] = context.sourceCode.getDeclaredVariables(specifier);
  const references = binding?.references ?? [];
  for (const { identifier } of references) {
    const assertion = namespace
      ? memberNamed(identifier, "expect")
      : identifier;
    if (assertion) {
      checkFixtureAssertion(context, assertion);
    }
  }
}

// Biome handles direct Playwright imports, but not our extended test fixture.
// Follow the imported binding so aliases work and shadowed helpers are untouched.
const webFirstFixtureAssertions: Rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      retry:
        "Use await expect(locator).{{matcher}}() (or .not) so Playwright retries the assertion.",
    },
  },
  create(context) {
    return {
      ImportDeclaration: (node) => {
        const source = node.source.value.replace(moduleExtension, "");
        if (
          !source.endsWith("/base") ||
          resolve(dirname(context.filename), source) !== fixturePath
        ) {
          return;
        }
        for (const specifier of node.specifiers) {
          checkFixtureImport(context, specifier);
        }
      },
    };
  },
};

export default {
  meta: { name: "querylane" },
  rules: {
    "no-manual-memoization": noManualMemoization,
    "web-first-fixture-assertions": webFirstFixtureAssertions,
  },
};
