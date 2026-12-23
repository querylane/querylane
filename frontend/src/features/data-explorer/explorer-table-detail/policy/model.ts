import type { TablePolicy } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { PolicyMode } from "@/protogen/querylane/console/v1alpha1/table_pb";

const policyModeLabel = (mode: PolicyMode) => {
  switch (mode) {
    case PolicyMode.RESTRICTIVE: {
      return "RESTRICTIVE";
    }
    case PolicyMode.PERMISSIVE: {
      return "PERMISSIVE";
    }

    case PolicyMode.UNSPECIFIED: {
      break;
    }
    default: {
      break;
    }
  }

  return "UNKNOWN";
};

const policyModePresentation = (mode: PolicyMode) =>
  mode === PolicyMode.RESTRICTIVE ? "policy-restrictive" : "policy-permissive";

const policyRoles = (policy: TablePolicy) =>
  policy.roles.length > 0 ? policy.roles : ["public"];

const formatPolicyRoles = (policy: TablePolicy) =>
  policyRoles(policy).join(", ");

const collectPolicyRoles = (policies: TablePolicy[]) => {
  const roles: string[] = [];
  const seen = new Set<string>();

  for (const policy of policies) {
    for (const role of policyRoles(policy)) {
      if (seen.has(role)) {
        continue;
      }

      seen.add(role);

      roles.push(role);
    }
  }

  return roles.length > 0 ? roles : ["public"];
};

export {
  collectPolicyRoles,
  formatPolicyRoles,
  policyModeLabel,
  policyModePresentation,
  policyRoles,
};
