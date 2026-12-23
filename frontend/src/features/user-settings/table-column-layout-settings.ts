import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { isNonEmptyString } from "@/lib/value-guards";

interface TableColumnLayout {
  fetchVisibleColumns?: true | undefined;
  hiddenColumns: string[];
  order: string[];
}

interface TableColumnLayoutSettingsState {
  layouts: Record<string, TableColumnLayout>;
  reconcileLayout: (tableName: string, columns: readonly string[]) => void;
  resetLayout: (tableName: string) => void;
  setLayout: (tableName: string, layout: TableColumnLayout) => void;
}

const isObjectRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const parseStringArray = (value: unknown) => {
  if (!Array.isArray(value)) {
    return null;
  }

  return [
    ...new Set(value.filter((item): item is string => isNonEmptyString(item))),
  ] satisfies string[] | null;
};

const parsePersistedLayout = (candidate: unknown) => {
  if (!isObjectRecord(candidate)) {
    return null;
  }

  const {
    hiddenColumns: hidden,
    order: savedOrder,
    fetchVisibleColumns,
  } = candidate;

  const hiddenColumns = parseStringArray(hidden);
  const order = parseStringArray(savedOrder);

  if (!(hiddenColumns && order)) {
    return null;
  }

  return {
    ...(fetchVisibleColumns === true
      ? { fetchVisibleColumns: true as const }
      : {}),
    hiddenColumns,
    order,
  } satisfies TableColumnLayout;
};

const parsePersistedLayouts = (value: unknown) => {
  const { layouts: saved } = isObjectRecord(value) ? value : {};
  const layouts: Record<string, TableColumnLayout> = {};

  if (!isObjectRecord(saved)) {
    return layouts;
  }

  for (const [tableName, candidate] of Object.entries(saved)) {
    const layout = parsePersistedLayout(candidate);

    if (isNonEmptyString(tableName) && layout) {
      layouts[tableName] = layout;
    }
  }

  return layouts;
};

const uniqueKnownColumns = (
  columns: readonly string[],
  knownColumns: ReadonlySet<string>
) => [...new Set(columns)].filter((column) => knownColumns.has(column));

const resolveTableColumnLayout = (
  columns: readonly string[],
  savedLayout?: TableColumnLayout
) => {
  const knownColumns = new Set(columns);
  const savedOrder = uniqueKnownColumns(savedLayout?.order ?? [], knownColumns);
  const savedOrderSet = new Set(savedOrder);

  const orderedColumns = [
    ...savedOrder,
    ...columns.filter((column) => !savedOrderSet.has(column)),
  ];

  const savedHiddenColumns = uniqueKnownColumns(
    savedLayout?.hiddenColumns ?? [],
    knownColumns
  );

  const [firstColumn] = orderedColumns;

  const hiddenColumns =
    isNonEmptyString(firstColumn) &&
    savedHiddenColumns.length === orderedColumns.length
      ? savedHiddenColumns.filter((column) => column !== firstColumn)
      : savedHiddenColumns;

  return {
    ...(savedLayout?.fetchVisibleColumns
      ? { fetchVisibleColumns: true as const }
      : {}),
    hiddenColumns,
    order: orderedColumns,
  } satisfies TableColumnLayout;
};

const resolveSelectedColumns = (layout: TableColumnLayout | undefined) => {
  if (!layout?.fetchVisibleColumns) {
    return [] satisfies string[];
  }

  const hiddenColumnKeys = new Set(layout.hiddenColumns);

  return layout.order.filter((column) => !hiddenColumnKeys.has(column));
};

const layoutsMatch = (first: TableColumnLayout, second: TableColumnLayout) =>
  first.order.join("\0") === second.order.join("\0") &&
  first.hiddenColumns.join("\0") === second.hiddenColumns.join("\0") &&
  Boolean(first.fetchVisibleColumns) === Boolean(second.fetchVisibleColumns);

const reorderVisibleTableColumns = ({
  hiddenColumns,
  order,
  sourceColumnKey,
  targetColumnKey,
}: {
  hiddenColumns: readonly string[];
  order: readonly string[];
  sourceColumnKey: string;
  targetColumnKey: string;
}) => {
  const hiddenColumnKeys = new Set(hiddenColumns);

  const visibleOrder = order.filter(
    (columnName) => !hiddenColumnKeys.has(columnName)
  );

  const sourceIndex = visibleOrder.indexOf(sourceColumnKey);
  const targetIndex = visibleOrder.indexOf(targetColumnKey);

  if (sourceIndex === -1 || targetIndex === -1 || sourceIndex === targetIndex) {
    return [...order] satisfies string[];
  }

  const [sourceColumn] = visibleOrder.splice(sourceIndex, 1);

  if (!isNonEmptyString(sourceColumn)) {
    return [...order] satisfies string[];
  }

  visibleOrder.splice(targetIndex, 0, sourceColumn);

  let visibleIndex = 0;

  return order.map((columnName) => {
    if (hiddenColumnKeys.has(columnName)) {
      return columnName;
    }

    const reorderedColumn = visibleOrder[visibleIndex] ?? columnName;

    visibleIndex += 1;

    return reorderedColumn;
  });
};

const useTableColumnLayoutSettingsStore =
  create<TableColumnLayoutSettingsState>()(
    persist(
      (set) => ({
        layouts: {},
        reconcileLayout: (tableName, columns) => {
          set((state) => {
            const current = state.layouts[tableName];

            if (!current) {
              return state;
            }

            const next = resolveTableColumnLayout(columns, current);

            if (layoutsMatch(current, next)) {
              return state;
            }

            return {
              layouts: { ...state.layouts, [tableName]: next },
            };
          });
        },
        resetLayout: (tableName) => {
          set((state) => {
            const layouts = { ...state.layouts };

            Reflect.deleteProperty(layouts, tableName);

            return { layouts };
          });
        },
        setLayout: (tableName, layout) => {
          set((state) => ({
            layouts: { ...state.layouts, [tableName]: layout },
          }));
        },
      }),
      {
        merge: (persisted, current) => ({
          ...current,
          layouts: parsePersistedLayouts(persisted),
        }),
        name: "querylane-table-column-layouts",
        partialize: (state) => ({ layouts: state.layouts }),
        storage: createJSONStorage(() => localStorage),
        version: 1,
      }
    )
  );

export type { TableColumnLayout };

export {
  reorderVisibleTableColumns,
  resolveSelectedColumns,
  resolveTableColumnLayout,
  useTableColumnLayoutSettingsStore,
};
