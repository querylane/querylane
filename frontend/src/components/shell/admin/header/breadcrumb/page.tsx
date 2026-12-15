import { Link, useLocation } from "@tanstack/react-router";
import { RoleKindBadge } from "@/components/console-pages/role/role-kind-badge";
import { PathSeparator } from "@/components/shell/admin/header/breadcrumb/path-separator";
import { OverflowAwareText } from "@/components/ui/querylane/overlays/overflow-tooltip";
import { usePermissions } from "@/hooks/api/console";
import {
  rolesForInstanceQueryInput,
  useListAllRolesQuery,
} from "@/hooks/api/role/directory";
import { resolveBreadcrumbTail } from "@/lib/admin/breadcrumb";
import { roleIdOf } from "@/lib/roles/members";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

const RoleBreadcrumbSegment = ({
  instanceId,
  roleId,
}: {
  instanceId: string;
  roleId: string;
}) => {
  const canReadRoles = usePermissions().can(Permission.ROLES_READ);

  const rolesQuery = useListAllRolesQuery(
    rolesForInstanceQueryInput(instanceId),
    { enabled: canReadRoles }
  );

  const roles = canReadRoles ? rolesQuery.data?.roles : undefined;
  const role = roles?.find((candidate) => roleIdOf(candidate) === roleId);

  return (
    <span className="hidden min-w-0 items-center gap-1.5 lg:flex">
      {canReadRoles ? (
        <Link
          className="rounded-sm px-1 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          params={{ instanceId }}
          to="/instances/$instanceId/roles"
        >
          Roles
        </Link>
      ) : (
        <span className="px-1 text-sm text-muted-foreground">Roles</span>
      )}
      <PathSeparator />
      <span
        aria-current="page"
        className="flex min-w-0 items-center gap-1.5 px-1"
      >
        <OverflowAwareText className="min-w-0" presentation="database">
          {role?.roleName ?? roleId}
        </OverflowAwareText>
        {role ? <RoleKindBadge role={role} /> : null}
      </span>
    </span>
  );
};

export const PageBreadcrumb = () => {
  const pathname = useLocation({ select: (location) => location.pathname });
  const tail = resolveBreadcrumbTail(pathname);

  if (tail.kind === "none") {
    return null;
  }

  if (tail.kind === "page") {
    return (
      <>
        <PathSeparator className="hidden lg:flex" />
        <span
          aria-current="page"
          className="hidden min-w-0 truncate px-2 py-1 text-sm font-medium text-foreground lg:block"
        >
          {tail.label}
        </span>
      </>
    );
  }

  return (
    <>
      <PathSeparator className="hidden lg:flex" />
      <RoleBreadcrumbSegment
        instanceId={tail.instanceId}
        roleId={tail.roleId}
      />
    </>
  );
};
