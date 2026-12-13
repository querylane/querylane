import { handleNavigationError } from "@/lib/routes/navigation-errors";
import { isNonEmptyString } from "@/lib/value-guards";

interface TableDetailPreloadSearch {
  category?: string | undefined;
  name?: string | undefined;
  schema?: string | undefined;
}

let tableDetailPreloadStarted = false;

function shouldPreloadTableDetail(search: TableDetailPreloadSearch) {
  return Boolean(
    search.category === "tables" &&
      isNonEmptyString(search.name?.trim()) &&
      search.schema?.trim()
  );
}

function preloadSelectedTableDetail(search: TableDetailPreloadSearch) {
  if (tableDetailPreloadStarted || !shouldPreloadTableDetail(search)) {
    return;
  }

  tableDetailPreloadStarted = true;

  import("@/features/data-explorer/explorer-table-detail").catch(
    (error: unknown) => {
      tableDetailPreloadStarted = false;

      handleNavigationError(error, { area: "data-explorer.table-preload" });
    }
  );
}

export { preloadSelectedTableDetail, shouldPreloadTableDetail };
