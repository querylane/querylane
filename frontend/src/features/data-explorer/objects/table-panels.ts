import { lazyRouteComponent } from "@tanstack/react-router";
import { LazyResultDataGrid } from "@/components/data-grid/table-data-grid/table/lazy-result";
import type { TableDetailTab } from "@/features/data-explorer/explorer-table-detail/tab";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";

export const TableMetadataPanel = lazyRouteComponent(
  async () => await import("@/features/data-explorer/table-metadata/panel"),
  "TableMetadataPanel"
);

export const preloadTablePanel = (tab: TableDetailTab) => {
  const panel = tab === "data" ? LazyResultDataGrid : TableMetadataPanel;

  handleNavigationResult(panel.preload?.(), {
    area: "data-explorer.table-panel",
  });
};
