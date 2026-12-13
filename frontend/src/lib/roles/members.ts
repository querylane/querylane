import { parseResourceLeafId } from "@/lib/resources/parse";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

export interface MembershipOptionBadge {
  key: string;
  label: string;
  tooltip: string;
}

export interface MemberEntry {
  adminOption: boolean;
  inheritOption: boolean;
  roleId: string;
  roleName: string;
  setOption: boolean;
}

export function roleIdOf(role: Role) {
  return parseResourceLeafId(role.name);
}

export function membershipOptionBadges(membership: {
  adminOption: boolean;
  inheritOption: boolean;
  setOption: boolean;
}) {
  const badges: MembershipOptionBadge[] = [];

  if (membership.adminOption) {
    badges.push({
      key: "admin",
      label: "Can grant",
      tooltip: "Can grant this membership to other roles (WITH ADMIN OPTION).",
    });
  }

  if (membership.inheritOption) {
    badges.push({
      key: "inherit",
      label: "Inherits",
      tooltip:
        "Privileges from this membership are used automatically (WITH INHERIT).",
    });
  }

  if (membership.setOption) {
    badges.push({
      key: "set",
      label: "Can SET ROLE",
      tooltip: "Can switch into this role with SET ROLE (WITH SET).",
    });
  }

  return badges;
}

export function buildInverseMembershipIndex(roles: Role[]) {
  const index = new Map<string, MemberEntry[]>();

  for (const child of roles) {
    for (const membership of child.memberOf) {
      const entry: MemberEntry = {
        adminOption: membership.adminOption,
        inheritOption: membership.inheritOption,
        roleId: roleIdOf(child),
        roleName: child.roleName,
        setOption: membership.setOption,
      };

      const existing = index.get(membership.roleName);

      if (existing) {
        existing.push(entry);
      } else {
        index.set(membership.roleName, [entry]);
      }
    }
  }

  return index;
}
