const PREDEFINED_ROLES: Record<string, PredefinedRoleInfo> = {
  pg_checkpoint: {
    implicit: ["EXECUTE the CHECKPOINT command"],
    since: "PG 15",
    summary: "Run CHECKPOINT without being a superuser.",
  },
  pg_create_subscription: {
    implicit: ["CREATE SUBSCRIPTION (given CREATE on the database)"],
    since: "PG 16",
    summary: "Create logical-replication subscriptions.",
  },
  pg_database_owner: {
    implicit: [
      "Has no explicit members and no privileges by default",
      "Its sole implicit member is whoever owns the current database — privileges GRANTed to pg_database_owner flow to each database's owner, with no pg_auth_members row",
    ],
    since: "PG 14",
    summary: "Implicitly held by each database's owner.",
  },
  pg_execute_server_program: {
    implicit: ["COPY ... FROM/TO PROGRAM as the postgres OS user"],
    since: "PG 11",
    summary: "Execute server-side programs as the database OS user.",
  },
  pg_maintain: {
    implicit: [
      "VACUUM, ANALYZE, CLUSTER, REINDEX, REFRESH MATERIALIZED VIEW, and LOCK TABLE on all relations",
    ],
    since: "PG 17",
    summary: "Run VACUUM, ANALYZE, REINDEX, CLUSTER, REFRESH on any relation.",
  },
  pg_monitor: {
    implicit: [
      "Member of pg_read_all_settings, pg_read_all_stats, and pg_stat_scan_tables",
      "Read monitoring views and EXECUTE monitoring functions normally restricted to superusers",
    ],
    since: "PG 10",
    summary: "Read all monitoring views, settings, and statistics.",
  },
  pg_read_all_data: {
    implicit: [
      "SELECT on every table, view, and sequence",
      "USAGE on every schema",
      "Does NOT bypass row-level security — RLS policies still restrict rows",
    ],
    since: "PG 14",
    summary: "Read every table, view, and sequence in all databases.",
  },
  pg_read_all_settings: {
    implicit: [
      "Read every configuration variable, including superuser-restricted ones",
    ],
    since: "PG 10",
    summary: "Read all configuration settings, including superuser-only ones.",
  },
  pg_read_all_stats: {
    implicit: [
      "Read all pg_stat_* views and statistics-related functions",
      "See queries and activity of other roles",
    ],
    since: "PG 10",
    summary: "Read all pg_stat_* views and statistics functions.",
  },
  pg_read_server_files: {
    implicit: [
      "COPY and pg_read_file() from any path the postgres OS user can read",
    ],
    since: "PG 11",
    summary: "Read files from anywhere on the server filesystem.",
  },
  pg_signal_autovacuum_worker: {
    implicit: ["Cancel or terminate autovacuum worker backends"],
    since: "PG 18",
    summary: "Signal autovacuum worker processes.",
  },
  pg_signal_backend: {
    implicit: [
      "EXECUTE pg_cancel_backend() and pg_terminate_backend() against other non-superuser sessions",
      "Cannot signal superuser-owned backends",
    ],
    since: "PG 10",
    summary: "Cancel or terminate other non-superuser backends.",
  },
  pg_stat_scan_tables: {
    implicit: [
      "EXECUTE monitoring functions that may take ACCESS SHARE locks on tables",
    ],
    since: "PG 10",
    summary: "Run monitoring functions that may lock tables briefly.",
  },
  pg_use_reserved_connections: {
    implicit: ["Connect using slots set aside by reserved_connections"],
    since: "PG 16",
    summary: "Use reserved connection slots.",
  },
  pg_write_all_data: {
    implicit: [
      "INSERT, UPDATE, DELETE on every table",
      "USAGE on every schema",
      "Does NOT bypass row-level security — RLS policies still restrict rows",
    ],
    since: "PG 14",
    summary: "Write to every table in all databases (no SELECT implied).",
  },
  pg_write_server_files: {
    implicit: ["COPY ... TO any path the postgres OS user can write"],
    since: "PG 11",
    summary: "Write files to anywhere on the server filesystem.",
  },
};

export interface PredefinedRoleInfo {
  implicit: string[];
  since: string;
  summary: string;
}

export function isPredefinedRoleName(roleName: string) {
  return roleName.startsWith("pg_");
}

export function predefinedRoleInfo(roleName: string) {
  return PREDEFINED_ROLES[roleName] ?? null;
}
