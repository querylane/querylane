import type { SidebarPaths } from "@/components/shell/workspace-sidebar/paths";
import { isNonEmptyString } from "@/lib/value-guards";

function matchesPath(pathname: string, target?: string) {
  if (!isNonEmptyString(target)) {
    return false;
  }

  return pathname === target || pathname === `${target}/`;
}

export interface NavActiveState {
  databaseExplorer: boolean;
  databaseExtensions: boolean;
  databaseOverview: boolean;
  databaseSql: boolean;
  databaseWorkbench: boolean;
  instanceActivity: boolean;
  instanceConfiguration: boolean;
  instanceOverview: boolean;
  instanceRoles: boolean;
}

export function buildNavActiveState({
  pathname,
  paths,
}: {
  pathname: string;
  paths: SidebarPaths;
}) {
  return {
    databaseExplorer: matchesPath(pathname, paths.databaseExplorer),
    databaseExtensions: matchesPath(pathname, paths.databaseExtensions),
    databaseOverview: matchesPath(pathname, paths.databaseOverview),
    databaseSql: matchesPath(pathname, paths.databaseSql),
    databaseWorkbench: matchesPath(pathname, paths.databaseWorkbench),
    instanceActivity: matchesPath(pathname, paths.instanceActivity),
    instanceConfiguration: matchesPath(pathname, paths.instanceConfiguration),
    instanceOverview: matchesPath(pathname, paths.instanceOverview),
    instanceRoles: matchesPath(pathname, paths.instanceRoles),
  } satisfies NavActiveState;
}
