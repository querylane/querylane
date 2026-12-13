import type { TablePolicy } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { PolicyMode } from "@/protogen/querylane/console/v1alpha1/table_pb";

function policyModeLabel(mode: PolicyMode) {
  switch (mode) {
    case PolicyMode.RESTRICTIVE:
      return "RESTRICTIVE";
    case PolicyMode.PERMISSIVE:
      return "PERMISSIVE";
    case PolicyMode.UNSPECIFIED:
    default:
      return "UNKNOWN";
  }
}

function policyModePresentation(mode: PolicyMode) {
  return mode === PolicyMode.RESTRICTIVE
    ? "policy-restrictive"
    : "policy-permissive";
}

function policyRoles(policy: TablePolicy) {
  return policy.roles.length > 0 ? policy.roles : ["public"];
}

function formatPolicyRoles(policy: TablePolicy) {
  return policyRoles(policy).join(", ");
}

function collectPolicyRoles(policies: TablePolicy[]) {
  const roles: string[] = [];
  const seen = new Set<string>();

  for (const policy of policies) {
    for (const role of policyRoles(policy)) {
      if (!seen.has(role)) {
        seen.add(role);

        roles.push(role);
      }
    }
  }

  return roles.length > 0 ? roles : ["public"];
}

export {
  collectPolicyRoles,
  formatPolicyRoles,
  policyModeLabel,
  policyModePresentation,
  policyRoles,
};
