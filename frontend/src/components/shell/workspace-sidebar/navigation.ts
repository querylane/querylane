import {
  Activity,
  CodeXml,
  DatabaseZap,
  FolderTree,
  LayoutDashboard,
  Puzzle,
  Settings,
  SquareTerminal,
  Users,
} from "lucide-react";
import type { NavActiveState } from "@/components/shell/workspace-sidebar/active-state";
import type {
  NavKey,
  NavSection,
} from "@/components/shell/workspace-sidebar/navigation-items";
import type {
  NavigationIds,
  SidebarPaths,
} from "@/components/shell/workspace-sidebar/paths";
import { buildCanonicalAdminSearch } from "@/lib/admin/navigation";
import type { AdminPageId } from "@/lib/admin/scope";
import type { InstanceLayoutSearch } from "@/lib/admin/search";
import type { CanonicalAdminPageTarget } from "@/lib/admin/target";
import { resolveCanonicalAdminPageTarget } from "@/lib/admin/target";
import type { ScopeLevel } from "@/lib/database/navigation";
import { isNonEmptyString } from "@/lib/value-guards";

type NavLinkProps = CanonicalAdminPageTarget & {
  currentPage?: AdminPageId | undefined;
  targetPage: AdminPageId;
};

const buildNavLinkSearch = (
  link: NavLinkProps,
  previous: InstanceLayoutSearch
) =>
  buildCanonicalAdminSearch(previous, {
    currentPage: link.currentPage,
    targetPage: link.targetPage,
  });

/**
 * Build sidebar link props so internal navigation remains native: users keep
 * Cmd/Ctrl-click, middle-click, accessibility, and router preload semantics.
 */
const buildNavLinkProps = ({
  currentPage,
  ids,
}: {
  currentPage?: AdminPageId | undefined;
  ids: NavigationIds;
}) => {
  const links: Partial<Record<NavKey, NavLinkProps>> = {};

  const linkToPage = ({ page }: { page: AdminPageId }) => {
    const target = resolveCanonicalAdminPageTarget({ ids, page });

    if (target) {
      links[page] = {
        ...target,
        currentPage,
        targetPage: page,
      };
    }
  };

  if (isNonEmptyString(ids.instanceId)) {
    linkToPage({ page: "instance.overview" });

    linkToPage({ page: "instance.activity" });

    linkToPage({ page: "instance.roles" });

    linkToPage({ page: "instance.configuration" });
  }

  if (
    isNonEmptyString(ids.instanceId) &&
    typeof ids.databaseId === "string" &&
    ids.databaseId.length > 0
  ) {
    linkToPage({ page: "database.overview" });

    linkToPage({ page: "database.extensions" });

    linkToPage({ page: "database.explorer" });

    linkToPage({ page: "database.sql" });

    linkToPage({ page: "database.workbench" });
  }

  return links;
};

const getInstanceNav = ({
  active,
  paths,
}: {
  active: NavActiveState;
  paths: SidebarPaths;
}) => {
  const items: NavSection["items"] = [
    {
      icon: LayoutDashboard,
      isActive: active.instanceOverview,
      isDisabled: !isNonEmptyString(paths.instanceOverview),
      key: "instance.overview",
      label: "Overview",
    },
    {
      icon: Activity,
      isActive: active.instanceActivity,
      isDisabled: !isNonEmptyString(paths.instanceActivity),
      key: "instance.activity",
      label: "Activity",
    },
    {
      icon: Users,
      isActive: active.instanceRoles,
      isDisabled: !isNonEmptyString(paths.instanceRoles),
      key: "instance.roles",
      label: "Roles",
    },
    {
      icon: Settings,
      isActive: active.instanceConfiguration,
      isDisabled: !isNonEmptyString(paths.instanceConfiguration),
      key: "instance.configuration",
      label: "Configuration",
    },
  ];

  return [{ items, title: "Instance" }] satisfies NavSection[];
};

const getDatabaseNav = ({
  active,
  paths,
}: {
  active: NavActiveState;
  paths: SidebarPaths;
}) =>
  [
    {
      items: [
        {
          icon: DatabaseZap,
          isActive: active.databaseOverview,
          isDisabled: !isNonEmptyString(paths.databaseOverview),
          key: "database.overview",
          label: "Overview",
        },
        {
          icon: CodeXml,
          isActive: active.databaseWorkbench,
          isDisabled: !isNonEmptyString(paths.databaseWorkbench),
          key: "database.workbench",
          label: "SQL workbench",
        },
        {
          icon: Puzzle,
          isActive: active.databaseExtensions,
          isDisabled: !isNonEmptyString(paths.databaseExtensions),
          key: "database.extensions",
          label: "Extensions",
        },
        {
          icon: FolderTree,
          isActive: active.databaseExplorer,
          isDisabled: !isNonEmptyString(paths.databaseExplorer),
          key: "database.explorer",
          label: "Data Explorer",
        },
        {
          icon: SquareTerminal,
          isActive: active.databaseSql,
          isDisabled: !isNonEmptyString(paths.databaseSql),
          key: "database.sql",
          label: "SQL",
        },
      ],
      title: "Database",
    },
  ] satisfies NavSection[];

const getNavForScope = ({
  active,
  paths,
  scopeLevel,
}: {
  active: NavActiveState;
  paths: SidebarPaths;
  scopeLevel: ScopeLevel;
}) => {
  const sections: NavSection[] = [];

  if (scopeLevel === "instance" || scopeLevel === "database") {
    sections.push(...getInstanceNav({ active, paths }));
  }

  if (scopeLevel === "database") {
    sections.push(...getDatabaseNav({ active, paths }));
  }

  return sections;
};

const getNextStepHint = (
  scopeLevel: ScopeLevel,
  databasesUnavailable: boolean
) => {
  if (scopeLevel === "none") {
    return "Select an instance to get started";
  }

  return scopeLevel === "instance" && !databasesUnavailable
    ? "Select a database to explore schemas, extensions, and queries"
    : null;
};

export type { NavLinkProps };

export {
  buildNavLinkProps,
  buildNavLinkSearch,
  getNavForScope,
  getNextStepHint,
};
