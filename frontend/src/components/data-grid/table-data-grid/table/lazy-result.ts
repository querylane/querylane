import { lazyRouteComponent } from "@tanstack/react-router";

export const LazyResultDataGrid = lazyRouteComponent(
  async () =>
    await import("@/components/data-grid/table-data-grid/result-data-grid"),
  "ResultDataGrid"
);
