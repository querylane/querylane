import type { ReactNode } from "react";
import type {
  RenderOpenReferencedTableLink,
  TableForeignKeyReference,
} from "./cell/reference-state";

interface TableGridPanel {
  grid: ReactNode;
  lastFetchedLabel: string;
  status: "loading" | "ready" | "unavailable";
}

interface TableDataGridProps {
  active: boolean;
  allowSqlExport?: boolean | undefined;
  children?: (panel: TableGridPanel) => ReactNode;
  foreignKeyReferences?: readonly TableForeignKeyReference[] | undefined;
  initialPageSize?: number | undefined;
  name: string;
  renderOpenReferencedTableLink?: RenderOpenReferencedTableLink | undefined;
}

export type { TableDataGridProps, TableGridPanel };
