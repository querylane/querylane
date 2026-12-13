import type { RuleTester } from "oxlint/plugins-dev";

type Rule = Extract<Parameters<RuleTester["run"]>[1], { create: unknown }>;

type Context = Parameters<Rule["create"]>[0];

type Node = Parameters<Context["sourceCode"]["getScope"]>[0];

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

export type { Context, Node, Rule };

export { accessedName, propertyName };
