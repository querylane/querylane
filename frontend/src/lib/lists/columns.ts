import { createContext, use, useState } from "react";
import type { ListSort } from "@/lib/lists/layout";
import { resolveListColumnOrder, resolveListSorting } from "@/lib/lists/layout";
import type { ListColumnOption } from "./column-options";
import type { ListColumnsSearch } from "./search";
import { MAX_SORT_COLUMNS } from "./search";

type ColumnSelections = NonNullable<ListColumnsSearch["columns"]>;

interface ColumnSelectionStore {
  layout?: {
    orders: Record<string, string[]>;
    sortings: Record<string, ListSort[]>;
    setOrder: (key: string, order: string[] | undefined) => void;
    setSorting: (key: string, sorting: ListSort[] | undefined) => void;
    resetColumns: (key: string) => void;
  };
  selections: ColumnSelections;
  setSelection: (key: string, columns: string[] | undefined) => void;
}

const ColumnSelectionContext = createContext<ColumnSelectionStore | null>(null);

const useListColumns = (key: string | undefined) => {
  const store = use(ColumnSelectionContext);
  const [localSelection, setLocalSelection] = useState<string[] | undefined>();

  return {
    selection:
      key !== undefined && store !== null
        ? store.selections[key]
        : localSelection,
    setSelection: (selection: string[] | undefined) => {
      if (key !== undefined && store !== null) {
        store.setSelection(key, selection);
      } else {
        setLocalSelection(selection);
      }
    },
  };
};

const useListColumnSelection = (
  key: string | undefined,
  columns: readonly ListColumnOption[]
) => {
  const layout = useListLayout(key);
  const available = columns.map((column) => column.id);
  const columnOrder = resolveListColumnOrder(layout.order, available);

  const setColumnOrder = (order: string[] | undefined) => {
    const next = resolveListColumnOrder(order, available);

    layout.setOrder(
      next.length === available.length &&
        next.every((id, index) => id === available[index])
        ? undefined
        : next
    );
  };

  return {
    visibleIds: columnOrder,
    columnOrder,
    setColumnOrder,
    resetColumns: () => {
      if (key !== undefined && layout.resetColumns) {
        layout.resetColumns(key);
      } else {
        layout.setOrder(undefined);
      }
    },
  };
};

const useListLayout = (key: string | undefined) => {
  const store = use(ColumnSelectionContext);
  const [order, setOrder] = useState<string[] | undefined>();
  const [sorting, setSorting] = useState<ListSort[] | undefined>();
  const layout = key === undefined ? undefined : store?.layout;

  return {
    order: layout && key !== undefined ? layout.orders[key] : order,
    sorting: layout && key !== undefined ? layout.sortings[key] : sorting,
    setOrder: (next: string[] | undefined) => {
      if (layout && key !== undefined) {
        layout.setOrder(key, next);
      } else {
        setOrder(next);
      }
    },
    setSorting: (next: ListSort[] | undefined) => {
      if (layout && key !== undefined) {
        layout.setSorting(key, next);
      } else {
        setSorting(next);
      }
    },
    resetColumns: layout?.resetColumns,
  };
};

const useListSorting = (
  key: string | undefined,
  available: readonly string[],
  initial: readonly ListSort[] = []
) => {
  const layout = useListLayout(key);
  const parsed = resolveListSorting(layout.sorting ?? initial, available);

  const stale =
    layout.sorting !== undefined &&
    layout.sorting.length > 0 &&
    parsed.length === 0;

  const sorting = stale ? resolveListSorting(initial, available) : parsed;

  return {
    sorting,
    setSorting: (next: ListSort[]) => {
      const normalized = resolveListSorting(next, available).slice(
        -MAX_SORT_COLUMNS
      );

      const isDefault =
        normalized.length === initial.length &&
        normalized.every(
          (sort, index) =>
            sort.id === initial[index]?.id && sort.desc === initial[index]?.desc
        );

      layout.setSorting(isDefault ? undefined : normalized);
    },
  };
};

export {
  ColumnSelectionContext,
  useListColumnSelection,
  useListColumns,
  useListLayout,
  useListSorting,
};
