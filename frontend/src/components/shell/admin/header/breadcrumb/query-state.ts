import type { useDb } from "@/lib/database/context-state";

export function getBreadcrumbQueryState(
  queryState: ReturnType<typeof useDb>["queryStates"]["instances"]
) {
  return {
    loading: !queryState.hasResolved,
    refreshing: queryState.isFetching && queryState.hasResolved,
  };
}
