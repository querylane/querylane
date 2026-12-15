import { formatPolicyCommand } from "@/lib/protobuf-enums";
import type { TablePolicy } from "@/protogen/querylane/console/v1alpha1/table_pb";
import {
  PolicyCommand,
  PolicyMode,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import { policyRoles } from "./model";

const policyAppliesToRole = (policy: TablePolicy, role: string) => {
  const roles = policyRoles(policy);

  return roles.includes("public") || roles.includes(role);
};

const policyAppliesToCommand = (policy: TablePolicy, command: PolicyCommand) =>
  policy.command === PolicyCommand.ALL || policy.command === command;

const policyPredicateForCommand = (
  policy: TablePolicy,
  command: PolicyCommand
) => {
  const usingExpression = policy.usingExpression.trim();
  const checkExpression = policy.checkExpression.trim();

  switch (command) {
    case PolicyCommand.INSERT: {
      return checkExpression || usingExpression || "true";
    }
    case PolicyCommand.UPDATE:
    case PolicyCommand.DELETE:
    case PolicyCommand.SELECT: {
      return usingExpression || "true";
    }

    case PolicyCommand.UNSPECIFIED:
    case PolicyCommand.ALL: {
      break;
    }
    default: {
      break;
    }
  }

  return usingExpression || checkExpression || "true";
};

const wrapPolicyPredicate = (predicate: string) =>
  predicate === "true" ? predicate : `(${predicate})`;

const joinPolicyPredicates = (predicates: string[], operator: "AND" | "OR") =>
  predicates.map((value) => wrapPolicyPredicate(value)).join(`\n${operator} `);

interface RlsPreviewModel {
  appliedPolicies: TablePolicy[];
  hasRows: boolean;
  predicate: string;
  verdict: string;
}

const emptyRlsPreview = (
  command: PolicyCommand,
  role: string,
  matchingPolicies: TablePolicy[]
) =>
  ({
    appliedPolicies: matchingPolicies,
    hasRows: false,
    predicate: "",
    verdict:
      command === PolicyCommand.INSERT
        ? `No permissive policy applies — RLS rejects every INSERT by ${role}.`
        : `No permissive policy applies — RLS returns zero rows for ${role} running ${formatPolicyCommand(command)}.`,
  }) satisfies RlsPreviewModel;

const combineRlsPredicates = (
  permissivePolicies: TablePolicy[],
  restrictivePolicies: TablePolicy[],
  command: PolicyCommand
) => {
  const permissivePredicate = joinPolicyPredicates(
    permissivePolicies.map((policy) =>
      policyPredicateForCommand(policy, command)
    ),
    "OR"
  );

  const restrictivePredicates = restrictivePolicies.map((policy) =>
    policyPredicateForCommand(policy, command)
  );

  if (restrictivePredicates.length === 0) {
    return permissivePredicate;
  }

  return [
    permissivePolicies.length === 1
      ? permissivePredicate
      : `(${permissivePredicate})`,
    ...restrictivePredicates.map((value) => wrapPolicyPredicate(value)),
  ].join("\nAND ");
};

const rlsPreviewVerdict = ({
  command,
  permissiveCount,
  restrictiveCount,
  role,
}: {
  command: PolicyCommand;
  permissiveCount: number;
  restrictiveCount: number;
  role: string;
}) => {
  const permissiveLabel =
    permissiveCount === 1
      ? "1 permissive policy applies"
      : `${permissiveCount.toLocaleString()} permissive policies apply`;

  const rowSubject = command === PolicyCommand.INSERT ? "a new row" : "a row";

  const matchCondition =
    permissiveCount === 1 ? "if it matches" : "if any one matches";

  const restrictiveCopy =
    restrictiveCount > 0
      ? ` ${restrictiveCount.toLocaleString()} restrictive ${
          restrictiveCount === 1 ? "policy" : "policies"
        } must also pass.`
      : "";

  const resultDescription =
    command === PolicyCommand.INSERT
      ? `New rows inserted by ${role} must satisfy:`
      : `Rows visible to ${role} are those where:`;

  return `${permissiveLabel} — ${rowSubject} passes ${matchCondition}.${restrictiveCopy} ${resultDescription}`;
};

const deriveRlsPreview = ({
  command,
  policies,
  role,
}: {
  command: PolicyCommand;
  policies: TablePolicy[];
  role: string;
}) => {
  const matchingPolicies = policies.filter(
    (policy) =>
      policyAppliesToRole(policy, role) &&
      policyAppliesToCommand(policy, command)
  );

  const permissivePolicies = matchingPolicies.filter(
    (policy) => policy.mode !== PolicyMode.RESTRICTIVE
  );

  const restrictivePolicies = matchingPolicies.filter(
    (policy) => policy.mode === PolicyMode.RESTRICTIVE
  );

  if (permissivePolicies.length === 0) {
    return emptyRlsPreview(command, role, matchingPolicies);
  }

  return {
    appliedPolicies: matchingPolicies,
    hasRows: true,
    predicate: combineRlsPredicates(
      permissivePolicies,
      restrictivePolicies,
      command
    ),
    verdict: rlsPreviewVerdict({
      command,
      permissiveCount: permissivePolicies.length,
      restrictiveCount: restrictivePolicies.length,
      role,
    }),
  } satisfies RlsPreviewModel;
};

export type { RlsPreviewModel };

export { deriveRlsPreview };
