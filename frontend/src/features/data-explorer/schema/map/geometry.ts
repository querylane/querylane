import { formatRows } from "@/features/data-explorer/format-rows";
import { normalizeEstimatedRowCount } from "@/lib/resources/format";
import type { SchemaMapTone } from "./palette";

const MAX_VISIBLE_COLUMNS = 8;

interface SchemaMapColumn {
  isForeignKey: boolean;
  isPrimaryKey: boolean;
  name: string;
  type: string;
}

interface SchemaMapNode {
  columns: SchemaMapColumn[];
  height: number;
  id: string;
  kind: "table";
  name: string;
  rowLabel: string;
  schemaName: string;
  tone: SchemaMapTone;
  truncatedColumnCount: number;
  x: number;
  y: number;
}

interface SchemaMapViewNode {
  definitionLabel: string;
  height: number;
  id: string;
  kind: "view";
  name: string;
  schemaName: string;
  tone: SchemaMapTone;
  x: number;
  y: number;
}

interface SchemaMapHull {
  height: number;
  label: string;
  tone: SchemaMapTone;
  width: number;
  x: number;
  y: number;
}

const rowLabel = (rowCount: bigint) => {
  const normalized = normalizeEstimatedRowCount(rowCount);

  return normalized > 0 ? formatRows(normalized) : "—";
};

export type { SchemaMapHull, SchemaMapNode, SchemaMapViewNode };

export { MAX_VISIBLE_COLUMNS, rowLabel };
