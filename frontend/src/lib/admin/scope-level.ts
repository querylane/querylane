import { isNonEmptyString } from "@/lib/value-guards";

/**
 * Resolves the admin shell scope from most specific to least specific.
 * Database routes outrank instance routes; missing route IDs mean no active scope.
 */
export const resolveScopeLevel = (routeIds: {
  databaseId?: string | undefined;
  instanceId?: string | undefined;
}) => {
  if (isNonEmptyString(routeIds.databaseId)) {
    return "database" as const;
  }

  if (isNonEmptyString(routeIds.instanceId)) {
    return "instance" as const;
  }

  return "none" as const;
};
