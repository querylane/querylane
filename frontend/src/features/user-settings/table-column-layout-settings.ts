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

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return null;
  }

  return [
    ...new Set(value.filter((item): item is string => isNonEmptyString(item))),
  ] satisfies string[] | null;
}

function parsePersistedLayout(tableName: string, candidate: unknown) {
  if (!(tableName && isObjectRecord(candidate))) {
    return undefined;
  }

  const hiddenColumns = parseStringArray(candidate["hiddenColumns"]);
  const order = parseStringArray(candidate["order"]);

  if (!(hiddenColumns && order)) {
    return undefined;
  }

  return {
    ...(candidate["fetchVisibleColumns"] === true
      ? { fetchVisibleColumns: true as const }
      : {}),
    hiddenColumns,
    order,
  } satisfies TableColumnLayout | undefined;
}

function parsePersistedLayouts(value: unknown) {
  if (!(isObjectRecord(value) && isObjectRecord(value["layouts"]))) {
    return {} satisfies Record<string, TableColumnLayout>;
  }

  const layouts: Record<string, TableColumnLayout> = {};
  const entries = Object.entries(value["layouts"]);

  for (const [tableName, candidate] of entries) {
    const layout = parsePersistedLayout(tableName, candidate);

    if (layout) {
      layouts[tableName] = layout;
    }
  }

  return layouts;
}

function uniqueKnownColumns(
  columns: readonly string[],
  knownColumns: ReadonlySet<string>
) {
  return [...new Set(columns)].filter((column) => knownColumns.has(column));
}

function resolveTableColumnLayout(
  columns: readonly string[],
  savedLayout?: TableColumnLayout
) {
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
}

function resolveSelectedColumns(layout: TableColumnLayout | undefined) {
  if (!layout?.fetchVisibleColumns) {
    return [] satisfies string[];
  }

  const hiddenColumnKeys = new Set(layout.hiddenColumns);

  return layout.order.filter((column) => !hiddenColumnKeys.has(column));
}

function layoutsMatch(first: TableColumnLayout, second: TableColumnLayout) {
  return (
    first.order.join("\0") === second.order.join("\0") &&
    first.hiddenColumns.join("\0") === second.hiddenColumns.join("\0") &&
    Boolean(first.fetchVisibleColumns) === Boolean(second.fetchVisibleColumns)
  );
}

function reorderVisibleTableColumns({
  hiddenColumns,
  order,
  sourceColumnKey,
  targetColumnKey,
}: {
  hiddenColumns: readonly string[];
  order: readonly string[];
  sourceColumnKey: string;
  targetColumnKey: string;
}) {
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
}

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
