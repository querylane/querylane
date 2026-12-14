import { isNonEmptyString } from "@/lib/value-guards";

interface TableDetailPreloadSearch {
  category?: string | undefined;
  name?: string | undefined;
  schema?: string | undefined;
}

let tableDetailPreloadPromise: Promise<unknown> | undefined;

function shouldPreloadTableDetail(search: TableDetailPreloadSearch) {
  return Boolean(
    search.category === "tables" &&
      isNonEmptyString(search.name?.trim()) &&
      search.schema?.trim()
  );
}

async function preloadTableDetail() {
  try {
    await import("@/features/data-explorer/explorer-table-detail");
  } catch {
    // Speculative loads must not block navigation; allow the next attempt to retry.
    tableDetailPreloadPromise = undefined;
  }
}

function preloadSelectedTableDetail(search: TableDetailPreloadSearch) {
  if (
    tableDetailPreloadPromise !== undefined ||
    !shouldPreloadTableDetail(search)
  ) {
    return;
  }

  tableDetailPreloadPromise = preloadTableDetail();
}

export { preloadSelectedTableDetail, shouldPreloadTableDetail };
