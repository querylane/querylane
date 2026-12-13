import { Lock } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import { usePermissions } from "@/hooks/api/console";
import { pageFeatures, pages } from "@/lib/admin/permissions";
import type { AdminPageId } from "@/lib/admin/scope";
import type { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

/**
 * Explains a disabled control on hover and keyboard focus. Pass a control that
 * stays focusable while disabled (Base UI `Button` with
 * `focusableWhenDisabled`), so it can be the tooltip trigger itself. Renders
 * the control untouched when `reason` is undefined.
 */
function DisabledReason({
  children,
  reason,
}: {
  children: ReactElement;
  reason: string | undefined;
}) {
  if (reason === undefined) {
    return children;
  }

  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}

/** A section or page placeholder that says why its content is unavailable. */
function UnavailableNotice({
  reason,
  title,
}: {
  reason: string;
  title: string;
}) {
  return (
    <div
      className="flex items-start gap-3 rounded-md border border-dashed px-4 py-3 text-muted-foreground"
      role="status"
    >
      <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-0.5">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-sm">{reason}</p>
      </div>
    </div>
  );
}

/**
 * Full-page explanation for a route the current permissions do not cover.
 * Pass the page id, or the permission plus a sentence subject for routes that
 * are not sidebar pages.
 */
function AccessDenied(
  props: { page: AdminPageId } | { feature: string; permission: Permission }
) {
  const { unavailableReason } = usePermissions();

  const [permission, feature] =
    "page" in props
      ? [pages[props.page], pageFeatures[props.page]]
      : [props.permission, props.feature];

  const reason =
    unavailableReason(permission, feature) ?? "This page isn't available.";

  return (
    <div className="mx-auto max-w-lg p-8">
      <UnavailableNotice reason={reason} title="Page unavailable" />
    </div>
  );
}

function Can({
  children,
  permission,
  fallback = null,
}: {
  children: ReactNode;
  permission: Permission;
  fallback?: ReactNode;
}) {
  const { can, isLoaded } = usePermissions();

  if (!isLoaded) {
    return null;
  }

  return can(permission) ? children : fallback;
}

function PermissionPage({
  children,
  page,
}: {
  children: ReactNode;
  page: AdminPageId | undefined;
}) {
  if (!page) {
    return children;
  }

  return (
    <Can fallback={<AccessDenied page={page} />} permission={pages[page]}>
      {children}
    </Can>
  );
}

export { AccessDenied, Can, DisabledReason, PermissionPage, UnavailableNotice };
