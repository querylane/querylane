import type { LucideIcon } from "lucide-react";
import {
  Columns3,
  FileCodeCorner,
  GitBranch,
  KeyRound,
  ListTree,
  Network,
  RadioTower,
  Rows3,
  ShieldCheck,
} from "lucide-react";
import type { FacetedFilterOption } from "@/components/ui/tables/data-table/facet-types";
import type { TableDetailTab } from "@/features/data-explorer/explorer-table-detail/tab";

interface TableDetailTabDefinition {
  icon: LucideIcon;
  label: string;
  value: TableDetailTab;
}

const TABLE_DETAIL_TAB_DEFINITIONS: Record<
  TableDetailTab,
  Omit<TableDetailTabDefinition, "value">
> = {
  columns: { icon: Columns3, label: "Columns" },
  constraints: { icon: GitBranch, label: "Constraints" },
  data: { icon: Rows3, label: "Data" },
  definition: { icon: FileCodeCorner, label: "Definition" },
  indexes: { icon: ListTree, label: "Indexes" },
  keys: { icon: KeyRound, label: "Keys" },
  partitions: { icon: Network, label: "Partitions" },
  policies: { icon: ShieldCheck, label: "Policies" },
  triggers: { icon: RadioTower, label: "Triggers" },
};

const TABLE_DETAIL_TABS: TableDetailTabDefinition[] = [
  { value: "data", ...TABLE_DETAIL_TAB_DEFINITIONS.data },
  { value: "columns", ...TABLE_DETAIL_TAB_DEFINITIONS.columns },
  { value: "keys", ...TABLE_DETAIL_TAB_DEFINITIONS.keys },
  { value: "partitions", ...TABLE_DETAIL_TAB_DEFINITIONS.partitions },
  { value: "indexes", ...TABLE_DETAIL_TAB_DEFINITIONS.indexes },
  { value: "constraints", ...TABLE_DETAIL_TAB_DEFINITIONS.constraints },
  { value: "policies", ...TABLE_DETAIL_TAB_DEFINITIONS.policies },
  { value: "triggers", ...TABLE_DETAIL_TAB_DEFINITIONS.triggers },
  { value: "definition", ...TABLE_DETAIL_TAB_DEFINITIONS.definition },
];

interface FacetFilterDefinition {
  handleSelectedValuesChange: (values: string[]) => void;
  label: string;
  options: FacetedFilterOption[];
  selectedValues: string[];
}

export type { FacetFilterDefinition };

export { TABLE_DETAIL_TAB_DEFINITIONS, TABLE_DETAIL_TABS };
