type StructureConstraintKind =
  | "check"
  | "exclusion"
  | "foreign_key"
  | "primary_key"
  | "unique";

interface StructureMapSchema {
  id: string;
  name: string;
  owner: string;
}

interface StructureMapColumn {
  columnName: string;
  isNullable: boolean;
  isPrimaryKey: boolean;
  isUnique?: boolean | undefined;
  rawType: string;
}

interface StructureMapConstraint {
  columnNames: string[];
  constraintName: string;
  referencedColumnNames: string[];
  referencedTable: string;
  type: StructureConstraintKind;
}

interface StructureMapIndex {
  indexName: string;
  isUnique: boolean;
  keyColumns: string[];
  method: string;
}

interface StructureMapPolicy {
  command: string;
  policyName: string;
  roles: string[];
}

interface StructureMapTrigger {
  enabled: boolean;
  events: string[];
  functionName: string;
  timing: string;
  triggerName: string;
}

interface StructureMapTable {
  columns: StructureMapColumn[];
  constraints: StructureMapConstraint[];
  indexes: StructureMapIndex[];
  policies: StructureMapPolicy[];
  schemaName: string;
  tableName: string;
  triggers: StructureMapTrigger[];
}

interface StructureMapView {
  comment: string;
  owner: string;
  schemaName: string;
  viewName: string;
  viewType: "materialized" | "standard";
}

export type {
  StructureConstraintKind,
  StructureMapColumn,
  StructureMapConstraint,
  StructureMapSchema,
  StructureMapTable,
  StructureMapView,
};
