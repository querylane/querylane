import nodePath from "node:path";
import { collectedTests } from "../testing/test-patterns.ts";
import type { Node, Rule } from "./syntax.ts";
import { propertyName } from "./syntax.ts";
import { projectPath, testFile, testSupport } from "./test-paths.ts";

const runnerRegistrations = new Set(["test", "it", "describe"]);

const isRunnerModule = (source: string) =>
  source === "@rstest/core" ||
  source === "playwright/test" ||
  source === "@playwright/test" ||
  source.endsWith("/browser.test-utils");

const importsRegistration = (specifier: Node) =>
  specifier.type === "ImportSpecifier" &&
  specifier.importKind !== "type" &&
  runnerRegistrations.has(propertyName(specifier.imported) ?? "");

const testBoundaries: Rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      uncollected:
        "No runner collects this file. Use .unit.test.ts(x) under src or quality, .integration.test.ts(x) or .browser.test.ts(x) under src, or .e2e.test.ts in a Playwright project.",
      dependency:
        "Production modules must not depend on tests, fixtures, or test helpers.",
    },
  },
  create(context) {
    const file = projectPath(context);

    if (testFile.test(file)) {
      return {
        Program: (node) => {
          if (
            collectedTests.every(
              (pattern) => !nodePath.matchesGlob(file, pattern)
            )
          ) {
            context.report({ node, messageId: "uncollected" });
          }
        },
      };
    }

    const production = file.startsWith("src/") && !testSupport.test(file);

    const checkSource = (source: Node | null) => {
      if (
        production &&
        source?.type === "Literal" &&
        typeof source.value === "string" &&
        testSupport.test(source.value)
      ) {
        context.report({ node: source, messageId: "dependency" });
      }
    };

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

export {
  importsRegistration,
  isRunnerModule,
  runnerRegistrations,
  testBoundaries,
};
