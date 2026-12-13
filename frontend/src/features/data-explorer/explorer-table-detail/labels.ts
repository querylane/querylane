import {
  ConstraintType,
  IdentityGeneration,
  Table_TableType,
} from "@/protogen/querylane/console/v1alpha1/table_pb";

type PillTone = "amber" | "blue" | "emerald" | "slate" | "violet";

const PILL_TONE_CLASSES: Record<PillTone, string> = {
  amber: "bg-amber-500/15 text-amber-800 dark:text-amber-400",
  blue: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  emerald: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  slate: "bg-muted text-muted-foreground",
  violet: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
};

const TABLE_TYPE_LABELS: Record<Table_TableType, string> = {
  [Table_TableType.UNSPECIFIED]: "",
  [Table_TableType.BASE_TABLE]: "base table",
  [Table_TableType.TEMPORARY]: "temporary",
  [Table_TableType.EXTERNAL]: "foreign",
  [Table_TableType.PARTITIONED]: "partitioned",
};

const IDENTITY_GENERATION_LABELS = {
  [IdentityGeneration.ALWAYS]: "ALWAYS",
  [IdentityGeneration.BY_DEFAULT]: "BY DEFAULT",
  [IdentityGeneration.UNSPECIFIED]: "",
} satisfies Record<IdentityGeneration, string>;

const CONSTRAINT_TYPE_LABELS: Record<ConstraintType, string> = {
  [ConstraintType.UNSPECIFIED]: "—",
  [ConstraintType.PRIMARY_KEY]: "PRIMARY KEY",
  [ConstraintType.UNIQUE]: "UNIQUE",
  [ConstraintType.FOREIGN_KEY]: "FOREIGN KEY",
  [ConstraintType.CHECK]: "CHECK",
  [ConstraintType.EXCLUSION]: "EXCLUSION",
};

export type { PillTone };

export {
  CONSTRAINT_TYPE_LABELS,
  IDENTITY_GENERATION_LABELS,
  PILL_TONE_CLASSES,
  TABLE_TYPE_LABELS,
};
