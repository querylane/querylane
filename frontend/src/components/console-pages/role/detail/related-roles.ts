"use client";

import { parseResourceLeafId } from "@/lib/resources/parse";
import type { MembershipOptionBadge } from "@/lib/roles/members";
import {
  isPredefinedRoleName,
  type PredefinedRoleInfo,
  predefinedRoleInfo,
} from "@/lib/roles/predefined";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

interface RelatedRole {
  grantor?: string | undefined;
  options: MembershipOptionBadge[];
  roleId: string;
  roleName: string;
}

interface BuiltinParent {
  roleId: string;
  roleName: string;
  summary: string | null;
}

function builtinDetailText(
  builtinInfo: PredefinedRoleInfo | null,
  builtinParents: string[]
) {
  if (builtinInfo) {
    return builtinInfo.summary;
  }

  if (builtinParents.length > 0) {
    return `Member of ${builtinParents.join(", ")} — inherits its implicit privileges.`;
  }

  return "Not a built-in role and not a member of one.";
}

function deriveBuiltinParents(role: Role) {
  const names: string[] = [];
  const details: BuiltinParent[] = [];

  for (const membership of role.memberOf) {
    if (isPredefinedRoleName(membership.roleName)) {
      names.push(membership.roleName);

      details.push({
        roleId: parseResourceLeafId(membership.role),
        roleName: membership.roleName,
        summary: predefinedRoleInfo(membership.roleName)?.summary ?? null,
      });
    }
  }

  return { details, names } satisfies {
    details: BuiltinParent[];
    names: string[];
  };
}

export type { BuiltinParent, RelatedRole };

export { builtinDetailText, deriveBuiltinParents };
