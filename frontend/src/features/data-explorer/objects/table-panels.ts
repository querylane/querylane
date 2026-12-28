import { lazyRouteComponent } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LazyResultDataGrid } from "@/components/data-grid/table-data-grid/table/lazy-result";
import type { TableDetailTab } from "@/features/data-explorer/explorer-table-detail/tab";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";

const TableMetadataPanel = lazyRouteComponent(
  async () => await import("@/features/data-explorer/table-metadata/panel"),
  "TableMetadataPanel"
);

const panelFor = (tab: TableDetailTab) =>
  tab === "data" ? LazyResultDataGrid : TableMetadataPanel;

const preloadTablePanel = (tab: TableDetailTab) => {
  handleNavigationResult(panelFor(tab).preload?.(), {
    area: "data-explorer.table-panel",
  });
};

const usePanelCodePending = (tab: TableDetailTab | undefined) => {
  const [prepared, setPrepared] = useState<TableDetailTab>();
  const preload = tab === undefined ? undefined : panelFor(tab).preload;
  const pending = tab !== prepared && preload !== undefined;

  const preparePanel = function preparePanel() {
    let canceled = false;

    const prepare = async () => {
      await preload?.();

      if (!canceled) {
        setPrepared(tab);
      }
    };

    if (pending) {
      handleNavigationResult(prepare(), { area: "data-explorer.table-panel" });
    }

    return () => {
      canceled = true;
    };
  };

  useEffect(preparePanel, [pending, preload, tab]);

  return pending;
};

export { preloadTablePanel, TableMetadataPanel, usePanelCodePending };
