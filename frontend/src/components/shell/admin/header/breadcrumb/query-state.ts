import type { useDb } from "@/lib/database/context-state";

export const getBreadcrumbQueryState = (
  queryState: ReturnType<typeof useDb>["queryStates"]["instances"]
) => ({
  loading: queryState.isPending,
  refreshing: queryState.isFetching && queryState.hasResolved,
});
