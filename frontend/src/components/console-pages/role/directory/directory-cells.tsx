import { ChevronRight } from "lucide-react";
import { RoleAvatar } from "@/components/console-pages/role/role-avatar";
import { RoleKindBadge } from "@/components/console-pages/role/role-kind-badge";
import { deriveRoleKind } from "@/lib/roles/kinds";
import {
  isPredefinedRoleName,
  predefinedRoleInfo,
} from "@/lib/roles/predefined";
import { isNonEmptyString } from "@/lib/value-guards";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

const NameCell = ({ role }: { role: Role }) => {
  const kind = deriveRoleKind(role);
  const isSystem = role.isSystemRole || isPredefinedRoleName(role.roleName);
  const builtinInfo = predefinedRoleInfo(role.roleName);
  const comment = isSystem ? undefined : role.comment || undefined;
  const subtitle = isSystem && builtinInfo ? builtinInfo.summary : comment;

  return (
    <div className="flex items-center gap-3">
      <RoleAvatar kind={kind} size="sm" />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate font-mono text-sm font-medium">
            {role.roleName}
          </span>
          <RoleKindBadge role={role} />
        </div>
        {isNonEmptyString(subtitle) ? (
          <div className="truncate text-xs text-muted-foreground">
            <span className="truncate">{subtitle}</span>
          </div>
        ) : null}
      </div>
      <ChevronRight
        aria-hidden="true"
        className="ml-auto size-4 text-muted-foreground/0 transition-colors group-hover:text-muted-foreground"
      />
    </div>
  );
};

const LoginCell = ({ role }: { role: Role }) => {
  if (role.attributes?.canLogin === true) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="size-1.5 rounded-full bg-positive-500" />
        Yes
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
      <span className="size-1.5 rounded-full bg-muted-foreground/35" />
      <span>No</span>
    </span>
  );
};

export { LoginCell, NameCell };
