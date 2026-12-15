import { isNonEmptyString } from "@/lib/value-guards";

const buildInstancePaths = (instanceBase?: string) => {
  if (!isNonEmptyString(instanceBase)) {
    return {} satisfies SidebarPaths;
  }

  return {
    instanceActivity: `${instanceBase}/activity`,
    instanceConfiguration: `${instanceBase}/configuration`,
    instanceOverview: instanceBase,
    instanceRoles: `${instanceBase}/roles`,
  } satisfies SidebarPaths;
};

const buildDatabasePaths = (databaseBase?: string) => {
  if (!isNonEmptyString(databaseBase)) {
    return {} satisfies SidebarPaths;
  }

  return {
    databaseExplorer: `${databaseBase}/explorer`,
    databaseExtensions: `${databaseBase}/extensions`,
    databaseOverview: databaseBase,
    databaseSql: `${databaseBase}/sql`,
    databaseWorkbench: `${databaseBase}/workbench`,
  } satisfies SidebarPaths;
};

export interface NavigationIds {
  databaseId?: string | undefined;
  instanceId?: string | undefined;
}

export interface SidebarPaths {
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

export const buildSidebarPaths = ({
  databaseId,
  instanceId,
}: NavigationIds) => {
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
  } satisfies SidebarPaths;
};
