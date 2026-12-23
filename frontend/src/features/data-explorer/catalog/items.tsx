"use client";

import type { CategoryKey } from "@/features/data-explorer/catalog/categories";
import type { ResourceItem } from "@/features/data-explorer/catalog/resource-selection";
import { formatBytes } from "@/lib/resources/format";
import { Table_TableType } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { View_ViewType } from "@/protogen/querylane/console/v1alpha1/view_pb";

export interface SchemaSummary {
  id: string;
  name: string;
  owner: string;
}

export interface TableSummary {
  id: string;
  name: string;
  rowCount: bigint;
  sizeBytes: bigint;
  type: Table_TableType;
}

export interface ViewSummary {
  id: string;
  name: string;
  rowCount: bigint;
  sizeBytes: bigint;
  type: View_ViewType;
}

export const pickDefaultSchema = (schemas: SchemaSummary[]) => {
  if (schemas.length === 0) {
    return null;
  }

  const publicSchema = schemas.find((schema) => schema.name === "public");

  return publicSchema ?? schemas[0] ?? null;
};

export const getItemsForCategory = (
  category: CategoryKey,
  tables: TableSummary[],
  views: ViewSummary[]
) => {
  switch (category) {
    case "tables": {
      return tables.map<ResourceItem>((table) => {
        const isPartitioned = table.type === Table_TableType.PARTITIONED;

        return {
          badge: isPartitioned
            ? { label: "part", tone: "violet" as const }
            : undefined,
          name: table.name,
          objectType: isPartitioned ? ("partitioned" as const) : "table",
          sizeLabel: formatBytes(table.sizeBytes),
        };
      });
    }
    case "views": {
      return views.map<ResourceItem>((view) => {
        const isMaterialized = view.type === View_ViewType.MATERIALIZED;

        return {
          badge: isMaterialized
            ? { label: "mat", tone: "violet" as const }
            : undefined,
          name: view.name,
          objectType: isMaterialized ? ("materialized" as const) : "view",
        };
      });
    }
    default: {
      return [] satisfies ResourceItem[];
    }
  }
};
