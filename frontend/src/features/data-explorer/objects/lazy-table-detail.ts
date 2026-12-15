import { lazyRouteComponent } from "@tanstack/react-router";
import type { DataExplorerSearch } from "@/features/data-explorer/data-explorer-route-search";
import { resolveTableTab } from "@/features/data-explorer/explorer-table-detail/tab";
import { preloadTablePanel } from "@/features/data-explorer/objects/table-panels";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";
import { isNonEmptyString } from "@/lib/value-guards";

export const TableDetail = lazyRouteComponent(
  async () => await import("@/features/data-explorer/explorer-table-detail"),
  "TableDetail"
);

export const preloadTableDetail = (tab?: string) => {
  handleNavigationResult(TableDetail.preload?.(), {
    area: "data-explorer.table-preload",
  });

  preloadTablePanel(resolveTableTab(tab));
};

export const preloadSelectedTableDetail = ({
  category,
  name,
  schema,
  tab,
}: DataExplorerSearch) => {
  if (
    category === "tables" &&
    isNonEmptyString(name?.trim()) &&
    isNonEmptyString(schema?.trim())
  ) {
    preloadTableDetail(tab);
  }
};
