"use client";

import type { NavActiveState } from "@/components/shell/workspace-sidebar/active-state";
import { buildNavActiveState } from "@/components/shell/workspace-sidebar/active-state";
import type { SidebarPaths } from "@/components/shell/workspace-sidebar/paths";
import type { AdminPageId } from "@/lib/admin/scope";
import { resolveRequestedAdminPageForScope } from "@/lib/admin/scope";
import type { InstanceLayoutSearch } from "@/lib/admin/search";
import type { ScopeLevel } from "@/lib/database/navigation";

export const resolveActivePage = ({
  search,
  pathname,
  paths,
  viewLevel,
}: {
  search: InstanceLayoutSearch;
  pathname: string;
  paths: SidebarPaths;
  viewLevel: ScopeLevel;
}) => {
  const pageParam = resolveRequestedAdminPageForScope(search.page, viewLevel);

  if (pageParam) {
    const blank: NavActiveState = {
      databaseExplorer: false,
      databaseExtensions: false,
      databaseOverview: false,
      databaseSql: false,
      databaseWorkbench: false,
      instanceActivity: false,
      instanceConfiguration: false,
      instanceOverview: false,
      instanceRoles: false,
    };

    const activeKeyMap: Record<AdminPageId, keyof NavActiveState> = {
      "database.explorer": "databaseExplorer",
      "database.extensions": "databaseExtensions",
      "database.overview": "databaseOverview",
      "database.sql": "databaseSql",
      "database.workbench": "databaseWorkbench",
      "instance.activity": "instanceActivity",
      "instance.configuration": "instanceConfiguration",
      "instance.overview": "instanceOverview",
      "instance.roles": "instanceRoles",
    };

    const key = activeKeyMap[pageParam];

    if (key) {
      blank[key] = true;
    }

    return blank;
  }

  return buildNavActiveState({
    pathname,
    paths,
  });
};
