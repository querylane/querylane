import { isNonEmptyString } from "@/lib/value-guards";
import type { Extension } from "@/protogen/querylane/console/v1alpha1/extension_pb";

type ExtensionScope = "cluster" | "database" | "schema" | "table";

type ExtensionSource =
  "bundled" | "community" | "core" | "postgresql" | "vendor";

interface CuratedExtensionDocs {
  about: string;
  applied: string;
  category: string;
  exampleSql: string;
  meta: string;
  minPostgres: number;
  provides: {
    label: string;
    value: string;
  }[];
  scope: ExtensionScope;
  source: ExtensionSource;
}

const EXTENSION_METADATA: Record<string, CuratedExtensionDocs> = {
  hstore: {
    about: "Stores key-value pairs in a single column with index support.",
    applied:
      "Enable it in the database that owns the tables using hstore columns.",
    category: "Data types",
    exampleSql:
      "SELECT settings -> 'sla_hours'\nFROM carriers\nWHERE settings ? 'sla_hours';",
    meta: "flexible attributes",
    minPostgres: 9,
    provides: [
      { label: "hstore type", value: "represent sparse attributes" },
      { label: "GIN indexing", value: "query keys and containment quickly" },
    ],
    scope: "table",
    source: "core",
  },
  pg_stat_statements: {
    about:
      "Records normalized query texts with call counts, total/mean time, rows, and buffer usage. This is the engine behind Querylane’s Query insights screen.",
    applied:
      "Loaded via shared_preload_libraries — tracks every database on the server once installed.",
    category: "Observability",
    exampleSql:
      "SELECT queryid, calls,\n       round(mean_exec_time::numeric, 1) AS mean_ms,\n       rows / greatest(calls, 1) AS rows_per_call\nFROM pg_stat_statements\nORDER BY total_exec_time DESC\nLIMIT 10;",
    meta: "powers Query insights",
    minPostgres: 9,
    provides: [
      {
        label: "pg_stat_statements view",
        value: "per-query timing, calls, rows, and I/O since last reset",
      },
      {
        label: "pg_stat_statements_reset()",
        value: "zero the counters to measure a specific window",
      },
      {
        label: "track_planning setting",
        value: "optionally record planner time per statement",
      },
    ],
    scope: "cluster",
    source: "core",
  },
  pg_trgm: {
    about:
      "Adds trigram matching for fuzzy text search and fast LIKE/ILIKE indexing.",
    applied:
      "Create trigram GIN or GiST indexes on the text columns you search.",
    category: "Search",
    exampleSql:
      "SELECT similarity(name, 'hansa lines') AS score\nFROM carriers\nWHERE name % 'hansa lines'\nORDER BY score DESC;",
    meta: "carrier name search",
    minPostgres: 9,
    provides: [
      { label: "% operator", value: "find similar text despite typos" },
      {
        label: "gin_trgm_ops",
        value: "index fuzzy search and LIKE/ILIKE predicates",
      },
    ],
    scope: "table",
    source: "core",
  },
  pgcrypto: {
    about:
      "Cryptographic helpers for hashing, HMAC, random bytes, and symmetric or public-key encryption.",
    applied:
      "Installed per database; call functions from application-owned schemas as needed.",
    category: "Security",
    exampleSql: "SELECT encode(digest('payload', 'sha256'), 'hex') AS sha256;",
    meta: "used by auth.users",
    minPostgres: 9,
    provides: [
      { label: "digest()", value: "compute hashes and checksums in SQL" },
      { label: "gen_random_uuid()", value: "generate random UUID values" },
      { label: "crypt()", value: "hash passwords with salts" },
    ],
    scope: "database",
    source: "core",
  },
  pgvector: {
    about:
      "Stores embeddings and runs vector similarity search in PostgreSQL with HNSW and IVFFlat indexes.",
    applied:
      "Create vector columns on embedding tables, then add HNSW or IVFFlat indexes for nearest-neighbor search.",
    category: "AI / vectors",
    exampleSql: "SELECT id\nFROM docs\nORDER BY embedding <=> $1\nLIMIT 5;",
    meta: "semantic search",
    minPostgres: 11,
    provides: [
      { label: "vector type", value: "store embeddings next to rows" },
      { label: "<=> operator", value: "rank rows by vector distance" },
      { label: "HNSW indexes", value: "accelerate nearest-neighbor search" },
    ],
    scope: "table",
    source: "community",
  },
  plpgsql: {
    about:
      "PostgreSQL's bundled procedural language for functions and triggers.",
    applied: "Created by default in new PostgreSQL databases.",
    category: "Languages",
    exampleSql:
      "CREATE FUNCTION touch_updated_at()\nRETURNS trigger\nLANGUAGE plpgsql\nAS $$\nBEGIN\n  NEW.updated_at = now();\n  RETURN NEW;\nEND;\n$$;",
    meta: "trigger logic",
    minPostgres: 9,
    provides: [
      { label: "Functions", value: "write server-side control flow" },
      { label: "Triggers", value: "run logic when rows change" },
    ],
    scope: "database",
    source: "bundled",
  },
  postgis: {
    about:
      "Adds geospatial types, indexes, and functions for points, polygons, distances, and projections.",
    applied:
      "Install per database and keep spatial tables in schemas that own geospatial data.",
    category: "Geospatial",
    exampleSql:
      "SELECT ST_Distance(port_a.geog, port_b.geog)\nFROM ports port_a, ports port_b;",
    meta: "maps and routes",
    minPostgres: 12,
    provides: [
      {
        label: "geometry/geography",
        value: "store points, lines, and polygons",
      },
      {
        label: "ST_* functions",
        value: "measure, transform, and join spatial data",
      },
      { label: "GiST indexes", value: "speed up spatial lookups" },
    ],
    scope: "database",
    source: "community",
  },
  timescaledb: {
    about:
      "Adds hypertables for automatic time partitioning, compression, and continuous aggregates.",
    applied:
      "Loaded via shared_preload_libraries, then enabled in databases that own time-series tables.",
    category: "Time-series",
    exampleSql: "SELECT create_hypertable('metrics', by_range('time'));",
    meta: "available to install",
    minPostgres: 12,
    provides: [
      {
        label: "hypertables",
        value: "partition time-series data automatically",
      },
      { label: "compression", value: "reduce storage for historical chunks" },
      {
        label: "continuous aggregates",
        value: "maintain rollups incrementally",
      },
    ],
    scope: "database",
    source: "vendor",
  },
  "uuid-ossp": {
    about:
      "Generates universally unique identifiers directly in PostgreSQL, including random and namespace-based UUIDs.",
    applied:
      "Install per database when UUID defaults or SQL-side UUID generation need uuid-ossp functions.",
    category: "Data types",
    exampleSql: "SELECT uuid_generate_v4();",
    meta: "default for shipments.id",
    minPostgres: 9,
    provides: [
      {
        label: "uuid_generate_v4()",
        value: "random UUIDs without application-side generation",
      },
      {
        label: "uuid_generate_v5()",
        value: "stable namespace-based identifiers",
      },
    ],
    scope: "database",
    source: "core",
  },
  vector: {
    about:
      "Stores embeddings and runs vector similarity search in PostgreSQL with HNSW and IVFFlat indexes.",
    applied:
      "Create vector columns on embedding tables, then add HNSW or IVFFlat indexes for nearest-neighbor search.",
    category: "AI / vectors",
    exampleSql: "SELECT id\nFROM docs\nORDER BY embedding <=> $1\nLIMIT 5;",
    meta: "semantic search",
    minPostgres: 11,
    provides: [
      { label: "vector type", value: "store embeddings next to rows" },
      { label: "<=> operator", value: "rank rows by vector distance" },
      { label: "HNSW indexes", value: "accelerate nearest-neighbor search" },
    ],
    scope: "table",
    source: "community",
  },
} satisfies Record<string, CuratedExtensionDocs>;

function extensionDisplayName(extension: Extension) {
  const fromName = extension.name.split("/").at(-1);

  if (isNonEmptyString(extension.displayName)) {
    return extension.displayName;
  }

  return isNonEmptyString(fromName) ? fromName : "unknown";
}

function curatedDocsForExtension(extension: Extension) {
  return EXTENSION_METADATA[extensionDisplayName(extension).toLowerCase()];
}

export type { CuratedExtensionDocs, ExtensionScope, ExtensionSource };

export { curatedDocsForExtension, extensionDisplayName };
