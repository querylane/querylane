import { observeTask } from "@/lib/background-task";
import { handleNavigationError } from "@/lib/routes/navigation-errors";
import { isNonEmptyString } from "@/lib/value-guards";

interface TableDetailPreloadSearch {
  category?: string | undefined;
  name?: string | undefined;
  schema?: string | undefined;
}

let tableDetailPreloadStarted = false;

const shouldPreloadTableDetail = (search: TableDetailPreloadSearch) =>
  Boolean(
    search.category === "tables" &&
      isNonEmptyString(search.name?.trim()) &&
      search.schema?.trim()
  );

const preloadSelectedTableDetail = (search: TableDetailPreloadSearch) => {
  if (tableDetailPreloadStarted || !shouldPreloadTableDetail(search)) {
    return;
  }

  tableDetailPreloadStarted = true;

  observeTask(
    import("@/features/data-explorer/explorer-table-detail"),
    (preloadError: unknown) => {
      tableDetailPreloadStarted = false;

      handleNavigationError(preloadError, {
        area: "data-explorer.table-preload",
      });
    }
  );
};

export { preloadSelectedTableDetail, shouldPreloadTableDetail };
