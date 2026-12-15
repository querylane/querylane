type MaterializedViewTab =
  | "data"
  | "columns"
  | "indexes"
  | "dependencies"
  | "definition";

const MATERIALIZED_VIEW_TABS: {
  label: string;
  value: MaterializedViewTab;
}[] = [
  { label: "Data", value: "data" },
  { label: "Columns", value: "columns" },
  { label: "Indexes", value: "indexes" },
  { label: "Dependencies", value: "dependencies" },
  { label: "Definition", value: "definition" },
];

const isMaterializedViewTab = (value: string): value is MaterializedViewTab =>
  MATERIALIZED_VIEW_TABS.some((definition) => definition.value === value);

export type { MaterializedViewTab };

export { isMaterializedViewTab, MATERIALIZED_VIEW_TABS };
