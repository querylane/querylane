import nodePath from "node:path";
import type { Context, Node, Rule } from "./syntax.ts";
import { accessedName, propertyName } from "./syntax.ts";
import { projectPath } from "./test-paths.ts";

const moduleExtension = /\.[jt]s$/u;

const locatorMatchers = new Map([
  ["isChecked", "toBeChecked"],
  ["isDisabled", "toBeDisabled"],
  ["isEditable", "toBeEditable"],
  ["isEnabled", "toBeEnabled"],
  ["isHidden", "toBeHidden"],
  ["isVisible", "toBeVisible"],
]);

const memberNamed = (object: Node, name: string) => {
  const { parent } = object;

  return parent?.type === "MemberExpression" &&
    parent.object === object &&
    accessedName(parent.property, parent.computed) === name
    ? parent
    : undefined;
};

const checkFixtureAssertion = (context: Context, reference: Node) => {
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
};

const checkFixtureImport = (context: Context, specifier: Node) => {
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
};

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
          !source.endsWith("/browser.test-utils") ||
          nodePath.posix.join(
            nodePath.posix.dirname(projectPath(context)),
            source
          ) !== "e2e/journeys/browser.test-utils"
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

export { webFirstFixtureAssertions };
