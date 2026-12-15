import {
  matchesNameFilter,
  resourceDisplayName,
} from "@/features/data-explorer/catalog/filter";
import type { SchemaSummary } from "@/features/data-explorer/catalog/items";
import type { selectionFromSearch } from "@/features/data-explorer/use-data-explorer-state";
import { buildTableName, buildViewName } from "@/lib/resources/names";

type ExplorerSelection = ReturnType<typeof selectionFromSearch>;

const selectedTableName = (
  selection: ExplorerSelection,
  selectedResourceName: string | undefined
) =>
  selection.kind === "resource" && selection.category === "tables"
    ? selectedResourceName
    : undefined;

const selectedViewName = (
  selection: ExplorerSelection,
  selectedResourceName: string | undefined
) =>
  selection.kind === "resource" && selection.category === "views"
    ? selectedResourceName
    : undefined;

const selectedResourceQueryError = ({
  selectedTableError,
  selectedViewError,
  selection,
}: {
  selectedTableError: unknown;
  selectedViewError: unknown;
  selection: ExplorerSelection;
}) => {
  const selectedResourceError =
    selection.kind === "resource" && selection.category === "tables"
      ? selectedTableError
      : selectedViewError;

  return selection.kind === "resource" ? selectedResourceError : undefined;
};

const buildSelectedResourceName = ({
  activeSchema,
  databaseId,
  instanceId,
  selection,
}: {
  activeSchema: SchemaSummary | null;
  databaseId: string;
  instanceId: string;
  selection: ExplorerSelection;
}) => {
  const schemaId = activeSchema?.id;
  const targetName = selection.kind === "resource" ? selection.name : undefined;

  if (
    schemaId !== undefined &&
    targetName !== undefined &&
    selection.kind === "resource" &&
    selection.category === "tables"
  ) {
    return buildTableName({
      instanceId,
      databaseId,
      schemaId,
      tableId: targetName,
    });
  }

  return schemaId !== undefined && targetName !== undefined
    ? buildViewName({ instanceId, databaseId, schemaId, viewId: targetName })
    : undefined;
};

const injectSelectedResource = <
  T extends { displayName?: string; name: string },
>(
  resources: T[],
  selected: T | undefined,
  query: string
) => {
  if (!(selected && matchesNameFilter(resourceDisplayName(selected), query))) {
    return resources;
  }

  if (resources.some((resource) => resource.name === selected.name)) {
    return resources.map((resource) =>
      resource.name === selected.name ? selected : resource
    );
  }

  return [...resources, selected].toSorted((left, right) =>
    resourceDisplayName(left).localeCompare(resourceDisplayName(right))
  );
};

export {
  buildSelectedResourceName,
  injectSelectedResource,
  selectedResourceQueryError,
  selectedTableName,
  selectedViewName,
};
