import type { AdminPageId } from "@/lib/admin-page";
import { isNonEmptyString } from "@/lib/value-guards";

function matchesPath(pathname: string, target?: string): boolean {
  if (!isNonEmptyString(target)) {
    return false;
  }
  return pathname === target || pathname === `${target}/`;
}

function buildInstancePaths(instanceBase?: string): SidebarPaths {
  if (!isNonEmptyString(instanceBase)) {
    return {};
  }
  return {
    instanceActivity: `${instanceBase}/activity`,
    instanceConfiguration: `${instanceBase}/configuration`,
    instanceOverview: instanceBase,
    instanceRoles: `${instanceBase}/roles`,
  };
}

function buildDatabasePaths(databaseBase?: string): SidebarPaths {
  if (!isNonEmptyString(databaseBase)) {
    return {};
  }
  return {
    databaseExplorer: `${databaseBase}/explorer`,
    databaseExtensions: `${databaseBase}/extensions`,
    databaseOverview: databaseBase,
    databaseSql: `${databaseBase}/sql`,
    databaseWorkbench: `${databaseBase}/workbench`,
  };
}

type NavKey = AdminPageId;

interface NavItem {
  badge?: string | number | undefined;
  /** Shown as a tooltip when the item is disabled by permissions. */
  disabledReason?: string | undefined;
  icon: React.ComponentType<{ className?: string }>;
  isActive?: boolean | undefined;
  isDisabled?: boolean | undefined;
  key: NavKey;
  label: string;
}

interface NavSection {
  items: NavItem[];
  title: string;
}

interface NavigationIds {
  databaseId?: string | undefined;
  instanceId?: string | undefined;
}

interface SidebarPaths {
  databaseExplorer?: string | undefined;
  databaseExtensions?: string | undefined;
  databaseOverview?: string | undefined;
  databaseSql?: string | undefined;
  databaseWorkbench?: string | undefined;
  instanceActivity?: string | undefined;
  instanceConfiguration?: string | undefined;
  instanceOverview?: string | undefined;
  instanceRoles?: string | undefined;
}

interface NavActiveState {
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

function buildSidebarPaths({
  databaseId,
  instanceId,
}: NavigationIds): SidebarPaths {
  const instanceBase = isNonEmptyString(instanceId)
    ? `/instances/${instanceId}`
    : undefined;
  const databaseBase =
    isNonEmptyString(instanceBase) &&
    typeof databaseId === "string" &&
    databaseId.length > 0
      ? `${instanceBase}/databases/${databaseId}`
      : undefined;

  return {
    ...buildInstancePaths(instanceBase),
    ...buildDatabasePaths(databaseBase),
  };
}

function buildNavActiveState({
  pathname,
  paths,
}: {
  pathname: string;
  paths: SidebarPaths;
}): NavActiveState {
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
  };
}

export type { NavActiveState, NavigationIds, NavKey, NavSection, SidebarPaths };
export { buildNavActiveState, buildSidebarPaths };
