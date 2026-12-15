import { runQueryAction } from "@/lib/query/action-errors";
import { handleAsyncAction } from "@/lib/ui-action";
import type { RefetchableQuery } from "./page-types";

const refreshPageData = (request: () => Promise<unknown>, area: string) => {
  handleAsyncAction(
    async () => await runQueryAction(request, { action: "retry", area })
  )();
};

const refreshEnabledQuery = (query: RefetchableQuery, area: string) => {
  if (query.isEnabled) {
    refreshPageData(query.refetch, area);
  }
};

export { refreshEnabledQuery, refreshPageData };
