import { lazyRouteComponent } from "@tanstack/react-router";
import type { DataExplorerSearch } from "@/features/data-explorer/data-explorer-route-search";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";
import { isNonEmptyString } from "@/lib/value-guards";

export const TableDetail = lazyRouteComponent(
  async () => await import("@/features/data-explorer/explorer-table-detail"),
  "TableDetail"
);

export const preloadSelectedTableDetail = ({
  category,
  name,
  schema,
}: DataExplorerSearch) => {
  if (
    category === "tables" &&
    isNonEmptyString(name?.trim()) &&
    isNonEmptyString(schema?.trim())
  ) {
    handleNavigationResult(TableDetail.preload?.(), {
      area: "data-explorer.table-preload",
    });
  }
};
