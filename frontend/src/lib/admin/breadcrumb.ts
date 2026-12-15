import { resolveImplicitAdminPageFromPathname } from "@/lib/admin/page";
import type { AdminPageId } from "@/lib/admin/scope";
import { parseRouteIdsFromPathname } from "@/lib/routes/ids";
import { isNonEmptyString } from "@/lib/value-guards";

const decodeSegment = (segment: string) => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};

type BreadcrumbTail =
  | { kind: "none" }
  | { kind: "page"; label: string }
  | { kind: "role"; instanceId: string; roleId: string };

const labels = {
  "instance.overview": "Overview",
  "instance.configuration": "Configuration",
  "instance.roles": "Roles",
  "instance.activity": null,
  "database.overview": "Overview",
  "database.extensions": "Extensions",
  "database.explorer": "Data Explorer",
  "database.sql": "SQL",
  "database.workbench": "SQL workbench",
} satisfies Record<AdminPageId, string | null>;

export const resolveBreadcrumbTail = (pathname: string) => {
  const { instanceId } = parseRouteIdsFromPathname(pathname);

  if (!isNonEmptyString(instanceId)) {
    return { kind: "none" } satisfies BreadcrumbTail;
  }

  const segments = pathname.split("/").filter(Boolean);

  if (segments[2] === "admin" && !isNonEmptyString(segments[3])) {
    return { kind: "page", label: "Admin" } satisfies BreadcrumbTail;
  }

  const page = resolveImplicitAdminPageFromPathname(pathname);

  if (page === "instance.roles" && isNonEmptyString(segments[3])) {
    return {
      instanceId,
      kind: "role",
      roleId: decodeSegment(segments[3]),
    } satisfies BreadcrumbTail;
  }

  const label = page === undefined ? null : labels[page];

  return label === null
    ? ({ kind: "none" } satisfies BreadcrumbTail)
    : ({ kind: "page", label } satisfies BreadcrumbTail);
};

export type { BreadcrumbTail };
