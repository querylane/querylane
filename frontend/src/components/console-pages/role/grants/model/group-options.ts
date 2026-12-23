import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const MIN_SAMPLE_ROWS = 8;

const GRANT_GROUPS: {
  hint: string;
  title: string;
  type: GrantObjectType;
}[] = [
  {
    hint: "Privileges on the database object itself.",
    title: "On the database",
    type: GrantObjectType.DATABASE,
  },
  {
    hint: "USAGE lets the role see objects inside; CREATE lets it add new ones.",
    title: "On schemas",
    type: GrantObjectType.SCHEMA,
  },
  {
    hint: "One row per table — Postgres tracks grants per table, not per schema.",
    title: "On tables",
    type: GrantObjectType.TABLE,
  },
  {
    hint: "Views are grantable independently of their underlying tables.",
    title: "On views",
    type: GrantObjectType.VIEW,
  },
  {
    hint: "Grantable like tables; SELECT reads the stored result.",
    title: "On materialized views",
    type: GrantObjectType.MATERIALIZED_VIEW,
  },
  {
    hint: "USAGE / SELECT / UPDATE — needed for SERIAL and IDENTITY columns.",
    title: "On sequences",
    type: GrantObjectType.SEQUENCE,
  },
  {
    hint: "Tables backed by an external data source.",
    title: "On foreign tables",
    type: GrantObjectType.FOREIGN_TABLE,
  },
  {
    hint: "EXECUTE is required to call the function or procedure.",
    title: "On functions",
    type: GrantObjectType.FUNCTION,
  },
  {
    hint: "Database-scoped objects addressed by OID.",
    title: "On large objects",
    type: GrantObjectType.LARGE_OBJECT,
  },
];

const AUTO_EXPAND_THRESHOLD = 12;

const MAX_SAMPLE_ROWS = Math.max(AUTO_EXPAND_THRESHOLD, MIN_SAMPLE_ROWS);

const EXAMPLE_LIMIT = 4;

export { AUTO_EXPAND_THRESHOLD, EXAMPLE_LIMIT, GRANT_GROUPS, MAX_SAMPLE_ROWS };
