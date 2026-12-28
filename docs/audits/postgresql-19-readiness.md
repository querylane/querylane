# PostgreSQL 14–19 GA compatibility and operational diagnostics reference

Updated: 2026-12-06. Repository baseline: `origin/main` (`bca89031`), post-PR [#415](https://github.com/querylane/querylane/pull/415) (`2aab06a1`).

## Status and history

This document replaces the pre-GA November 10, 2026 RC1 readiness checklist. That earlier checklist predated PostgreSQL 19 general availability and recorded infrastructure-blocked local Docker attempts against `postgres:19rc1-alpine` before PostgreSQL 19 support was implemented.

**Current status on `main`:** PostgreSQL 19.0 GA compatibility, real-server multi-major CI testing (14, 16, 18, and 19.0 GA including fresh mixed-major instance/meta combinations), and read-only PostgreSQL 19 operational diagnostics **shipped in PR [#415](https://github.com/querylane/querylane/pull/415)** (`2aab06a1`). User-facing operator guidance lives in [PostgreSQL compatibility](../site/postgresql-compatibility.mdx) and [Use Querylane](../site/use-querylane.mdx).

## Terminology boundary

- **Instance:** user-managed PostgreSQL server connection (host, port, credentials).
- **Database:** a database inside a PostgreSQL instance (`CREATE DATABASE`).
- **Schema:** a namespace inside a database (`public`, `pg_catalog`, custom schemas).
- **Meta database:** Querylane's own internal PostgreSQL persistence database—never conflated with a user instance.

## Automated CI test matrix

Defined in [`.github/workflows/backend-test.yml`](../../.github/workflows/backend-test.yml), [`taskfiles/backend.yaml`](../../taskfiles/backend.yaml), [`backend/integration/testutil/postgres.go`](../../backend/integration/testutil/postgres.go), and [`backend/integration/rpctest/suite_test.go`](../../backend/integration/rpctest/suite_test.go):

- **Default testcontainer baseline (`integration-tests` job and `task backend:test:integration`):** `postgres:18-alpine` (`defaultPostgresImage` in [`postgres.go`](../../backend/integration/testutil/postgres.go)).
- **Embedded storage unit/repository fixture:** [`backend/storage/testing.go`](../../backend/storage/testing.go) uses `embedded-postgres` (PostgreSQL 18) and does not consume `QUERYLANE_TEST_POSTGRES_IMAGE` or `QUERYLANE_TEST_META_POSTGRES_IMAGE`.
- **Fail-closed compatibility provider:** When either `QUERYLANE_TEST_POSTGRES_IMAGE` or `QUERYLANE_TEST_META_POSTGRES_IMAGE` is set, `requirePostgreSQLProvider` in [`postgres.go`](../../backend/integration/testutil/postgres.go) fails the test immediately if Docker is unavailable instead of skipping SQL fixtures.

### `postgres-compatibility` CI matrix (`.github/workflows/backend-test.yml`)

Each mixed-major leg starts fresh ephemeral containers rather than performing an in-place `pg_upgrade` of an existing database:

| Matrix label | Instance image (`QUERYLANE_TEST_POSTGRES_IMAGE`) | Meta image (`QUERYLANE_TEST_META_POSTGRES_IMAGE`) | Go packages |
| --- | --- | --- | --- |
| `19.0 instance and meta` | `postgres:19.0-alpine@sha256:8b0ff4cdf221f0c53d7fcda681d3b461be725c492cd881c5ec9c0ad25023f188` | Same container | `./engine/postgres ./integration/rpctest` |
| `19.0 instance, 18 meta` | `postgres:19.0-alpine@sha256:8b0ff4cdf221f0c53d7fcda681d3b461be725c492cd881c5ec9c0ad25023f188` | `postgres:18.6-alpine` | `./integration/rpctest` |
| `18 instance, 19.0 meta` | `postgres:18.6-alpine` | `postgres:19.0-alpine@sha256:8b0ff4cdf221f0c53d7fcda681d3b461be725c492cd881c5ec9c0ad25023f188` | `./integration/rpctest` |
| `16 instance` | `postgres:16.15-alpine` | N/A (`./engine/postgres` only) | `./engine/postgres` |
| `14 instance` | `postgres:14.24-alpine` | N/A (`./engine/postgres` only) | `./engine/postgres` |

Every matrix leg runs `docker info` followed by `go test -count=1 -v -timeout 6m -run 'Integration|RPCSuite' <packages>` with `fail-fast: false`.

## Source-verified implementation inventory

The three PG 19 statistics probes (**autovacuum priorities**, **cumulative lock statistics**, and **recovery health**) share [`ObservationAvailability`](../../proto/querylane/console/v1alpha1/observation.proto) (`AVAILABLE`, `UNSUPPORTED`, `RESTRICTED`, `UNAVAILABLE`, `NOT_APPLICABLE`), execute inside bounded read-only probe transactions, and verify both `server_version_num >= 190000` and exact catalog view/column/type contracts plus effective `SELECT` privileges before querying. `EXPLAIN` enhancements run inside the user's `EXPLAIN` transaction (gating `IO` on `server_version_num >= 190000` and `PLAN_ADVICE` on `pg_catalog.pg_settings`) without `ObservationAvailability`.

| Area | Backend & UI implementation | Real-server / unit verification | Verified behavior |
| --- | --- | --- | --- |
| **Autovacuum priorities** | [`autovacuum_priorities.go`](../../backend/engine/postgres/autovacuum_priorities.go), [`get_autovacuum_priorities.sql`](../../backend/engine/postgres/queries/get_autovacuum_priorities.sql), [`autovacuum-priorities-card.tsx`](../../frontend/src/components/console-pages/autovacuum-priorities-card.tsx) | [`autovacuum_priorities_test.go`](../../backend/engine/postgres/autovacuum_priorities_test.go), [`autovacuum_priorities_integration_test.go`](../../backend/engine/postgres/autovacuum_priorities_integration_test.go) | Discovers all 12 typed columns of `pg_catalog.pg_stat_autovacuum_scores`, filters to visible `relkind IN ('r', 'm')` outside `pg_*`/`information_schema` via owner/table privileges (not `pg_read_all_stats` alone), returns top 10 by `score DESC`, and rejects `NULL`/`NaN`/`Inf` as `UNAVAILABLE`. |
| **Cumulative lock statistics** | [`lock_statistics.go`](../../backend/engine/postgres/lock_statistics.go), [`get_lock_statistics.sql`](../../backend/engine/postgres/queries/get_lock_statistics.sql), [`pg19-lock-statistics-card.tsx`](../../frontend/src/components/console-pages/pg19-lock-statistics-card.tsx) | [`lock_statistics_test.go`](../../backend/engine/postgres/lock_statistics_test.go), [`lock_statistics_integration_test.go`](../../backend/engine/postgres/lock_statistics_integration_test.go) | Discovers all 5 typed columns of `pg_catalog.pg_stat_lock`, bounds cardinality to 64 lock types (`LIMIT 65`), classifies masked `NULL` rows as `RESTRICTED`, and rejects negative/non-finite/empty samples as `UNAVAILABLE`. |
| **Recovery health (primary vs standby)** | [`recovery_health.go`](../../backend/engine/postgres/recovery_health.go), [`get_recovery_health.sql`](../../backend/engine/postgres/queries/get_recovery_health.sql), [`server_info.go`](../../backend/engine/postgres/server_info.go), [`get_replica_replication_health.sql`](../../backend/engine/postgres/queries/get_replica_replication_health.sql), [`get_stats_access_health.sql`](../../backend/engine/postgres/queries/get_stats_access_health.sql), [`instance-health-rows.ts`](../../frontend/src/components/console-pages/instance-health-rows.ts) | [`standby_integration_test.go`](../../backend/engine/postgres/standby_integration_test.go), [`postgres_replication.go`](../../backend/integration/testutil/postgres_replication.go) | Distinguishes PG < 19 (`UNSUPPORTED`), primary / post-promotion (`NOT_APPLICABLE`, where `pg_stat_recovery` returns no rows), restricted or `NOINHERIT` standby (`RESTRICTED` warning—never treats 0 masked rows as healthy), and privileged standby (`AVAILABLE`, warning on `pause requested`, `paused`, or `promote_triggered`; base replication checks remain independent). Isolates `42501` on `pg_stat_get_recovery()` without hiding base replication health. |
| **`EXPLAIN` Scan I/O & passive Planner Advice** | [`execute_query.go`](../../backend/engine/postgres/execute_query.go), [`explain-plan-model.ts`](../../frontend/src/features/query-plan/explain-plan-model.ts), [`plan-overview.tsx`](../../frontend/src/features/query-plan/plan-overview.tsx), [`plan-node-inspector.tsx`](../../frontend/src/features/query-plan/plan-node-inspector.tsx) | [`execute_query_test.go`](../../backend/engine/postgres/execute_query_test.go), [`ga19_integration_test.go`](../../backend/engine/postgres/ga19_integration_test.go) | Adds `IO` on `EXPLAIN ANALYZE` for `server_version_num >= 190000` (surfaces 7 Scan I/O metrics including `Prefetch Capacity`); adds `PLAN_ADVICE` only when `pg_plan_advice.advice` already exists in `pg_catalog.pg_settings` on the session. Plain `EXPLAIN` runs the planning command without executing the underlying statement; never loads `pg_plan_advice` or applies advice. |
| **INCLUDE-column key correctness** | [`list_table_columns.sql`](../../backend/engine/postgres/queries/list_table_columns.sql), [`discover_row_identity.sql`](../../backend/engine/postgres/queries/discover_row_identity.sql) | [`compatibility_integration_test.go`](../../backend/engine/postgres/compatibility_integration_test.go) (`TestIncludedColumnsAreNotKeys`) | Slices `(indkey::smallint[])[0:indnkeyatts - 1]` so covering `INCLUDE` columns are excluded from primary-key, single-column unique, and keyset row-identity discovery. |
| **`oid8` & `regdatabase` types** | [`result_types.go`](../../backend/engine/postgres/result_types.go), [`value_convert.go`](../../backend/engine/postgres/value_convert.go) | [`compatibility_integration_test.go`](../../backend/engine/postgres/compatibility_integration_test.go) (`TestPostgres19IdentifierTypesRoundTrip`) | Maps built-in OIDs `6437` (`oid8`), `6442` (`_oid8`), `6490` (`regdatabase`), and `6491` (`_regdatabase`); preserves unsigned 64-bit `oid8` values as exact decimal `NumericValue` strings across reads, keyset cursors, and cell lookups, and reads `regdatabase` as database-name strings. |
| **Physical row identity & FDW safety** | [`physical_identity.go`](../../backend/engine/postgres/physical_identity.go), [`identity.go`](../../backend/engine/postgres/identity.go), [`cell_value.go`](../../backend/engine/postgres/cell_value.go), [`pagination.go`](../../backend/engine/postgres/pagination.go), [`has_foreign_descendant.sql`](../../backend/engine/postgres/queries/has_foreign_descendant.sql) | [`compatibility_integration_test.go`](../../backend/engine/postgres/compatibility_integration_test.go), [`foreign_rows_integration_test.go`](../../backend/engine/postgres/foreign_rows_integration_test.go) | Binds physical cell tokens to `tableoid:filenode:xmin:ctid` and hashes all descendant `(oid:relfilenode)` pairs under `AccessShare` into page tokens. Table rewrites (`REPACK`, `CLUSTER`, `VACUUM FULL`) invalidate both token types with `ErrInvalidPageToken`; ordinary tuple `UPDATE`s invalidate affected physical cell tokens (verified in `compatibility_integration_test.go`), while offset continuation tokens remain valid by construction because `UPDATE` does not change `relfilenode`. Disambiguates partitions via `tableoid`; refuses physical tokens for foreign relations (`relkind = 'f'`) and verifies PG 19 `postgres_fdw` `READ ONLY` propagation. |
| **Schema-qualified `pg_stat_statements`** | [`query_insights.go`](../../backend/engine/postgres/query_insights.go), [`get_top_queries.sql`](../../backend/engine/postgres/queries/get_top_queries.sql), [`get_pg_stat_statements_config.sql`](../../backend/engine/postgres/queries/get_pg_stat_statements_config.sql), [`server_info.go`](../../backend/engine/postgres/server_info.go) | [`query_insights_test.go`](../../backend/engine/postgres/query_insights_test.go), [`compatibility_integration_test.go`](../../backend/engine/postgres/compatibility_integration_test.go) (`TestQueryInsightsFindsExtensionOutsideSearchPath`) | Resolves extension schema from `pg_extension`/`pg_namespace` with identifier quoting; handles hidden `shared_preload_libraries` for non-superusers without reporting unavailable stats as zero. |
| **Startup & auth notice delivery** | [`postgres_notice.go`](../../backend/engine/postgres_notice.go), [`execute_query.go`](../../backend/engine/postgres/execute_query.go) | [`postgres_notice_test.go`](../../backend/engine/postgres_notice_test.go), [`auth_compatibility_integration_test.go`](../../backend/engine/postgres/auth_compatibility_integration_test.go), [`postgres_auth.go`](../../backend/integration/testutil/postgres_auth.go) | Buffers startup authentication notices—including PG 19 MD5 login deprecation warnings (`md5_password_warnings`, extended from PG 18 password-set warnings to successful MD5 logins in PG 19) and PG 19 `password_expiration_warning_threshold`—once per physical connection across versions, delivers to the first notice-capturing request without pooling leakage, enforces 100-notice / 4096-byte UTF-8 bounds (`QUERYLANE_NOTICE_TRUNCATED`), and drains final notices on `rows.Close()`. |
| **Cross-version catalog & I/O shapes** | [`list_table_columns.sql`](../../backend/engine/postgres/queries/list_table_columns.sql), [`list_table_constraints.sql`](../../backend/engine/postgres/queries/list_table_constraints.sql), [`get_io_metrics.sql`](../../backend/engine/postgres/queries/get_io_metrics.sql) | [`metadata_compatibility_integration_test.go`](../../backend/engine/postgres/metadata_compatibility_integration_test.go), [`compatibility_integration_test.go`](../../backend/engine/postgres/compatibility_integration_test.go) (`TestIOByteCounterShapes`) | Surfaces `STORED`/`VIRTUAL` generated columns (PG 18+ virtual), `NOT VALID` and PG 18+ `NOT ENFORCED` constraints via `to_jsonb(con)->>'conenforced'` (violating-row integration test runs on PG 19+), and `pg_stat_io` byte counters across PG 16–17 (`op_bytes`) and PG 18+ (`read_bytes`/`write_bytes`/`extend_bytes`). |
| **Read-only workbench SQL guardrails** | [`read_only_sql.go`](../../backend/service/sqlsvc/read_only_sql.go) | [`service_test.go`](../../backend/service/sqlsvc/service_test.go), [`compatibility_integration_test.go`](../../backend/engine/postgres/compatibility_integration_test.go) (`TestSQLTimeoutAndEarlyCloseReleaseConnection`) | Preflight admits only statements starting with `SELECT`, `WITH`, `VALUES`, `TABLE` or `SHOW`. It rejects multiple statements, `REPACK`, `CLUSTER`, `VACUUM`, `ANALYZE` and `GRANT` before execution. PostgreSQL’s read-only transaction and the connected role’s grants govern nested operations. Verifies `transaction_read_only = off` after timeout/early close. |
| **Privileges, RLS & meta migrations** | [`server_info.go`](../../backend/engine/postgres/server_info.go), [`get_stats_access_health.sql`](../../backend/engine/postgres/queries/get_stats_access_health.sql), [`database.go`](../../backend/cmd/server/database.go) | [`compatibility_integration_test.go`](../../backend/engine/postgres/compatibility_integration_test.go) (`TestRestrictedAndMonitoringLoginsRespectRLS`, `TestMetaMigrationsWithSeparateApplicationLogin`) | Verifies independent non-owner restricted and `pg_read_all_stats` logins (`NOSUPERUSER ... NOBYPASSRLS`) enforce RLS and hide revoked tables. Server startup runs `storage.MigrateDB` with the configured runtime meta login (requires database owner for pending migrations); the storage fixture additionally verifies reversible goose `Up`/`Down`/`Up` cycles and DML-only signing-key persistence once migrated. |

## Deferred operational controls (not enabled)

See [Not yet enabled operational controls](../site/postgresql-compatibility.mdx#not-yet-enabled-operational-controls) for the full operator-facing table covering `REPACK` (blocked in [`read_only_sql.go`](../../backend/service/sqlsvc/read_only_sql.go)), passive-only `pg_plan_advice`, and logical-replication / bulk `COPY` boundaries.

The SQL workbench rejects `WAIT FOR LSN`, including bounded waits. Use a separate PostgreSQL client on the physical standby. The [standby test](../../backend/engine/postgres/standby_integration_test.go) calls the engine directly, without the workbench preflight.

## Local revalidation commands

Use disposable containers only. From the repository root:

```sh
task backend:test:unit
task backend:test:integration
```

To run the exact package selection of an individual `.github/workflows/backend-test.yml` `postgres-compatibility` leg (failing closed if Docker is unavailable), run from `backend/`:

```sh
# 19.0 instance and meta
QUERYLANE_TEST_POSTGRES_IMAGE='postgres:19.0-alpine@sha256:8b0ff4cdf221f0c53d7fcda681d3b461be725c492cd881c5ec9c0ad25023f188' \
  go test -count=1 -v -timeout 6m -run 'Integration|RPCSuite' ./engine/postgres ./integration/rpctest

# 19.0 instance, 18 meta (fresh mixed-major containers)
QUERYLANE_TEST_POSTGRES_IMAGE='postgres:19.0-alpine@sha256:8b0ff4cdf221f0c53d7fcda681d3b461be725c492cd881c5ec9c0ad25023f188' \
QUERYLANE_TEST_META_POSTGRES_IMAGE='postgres:18.6-alpine' \
  go test -count=1 -v -timeout 6m -run 'Integration|RPCSuite' ./integration/rpctest

# 18 instance, 19.0 meta (fresh mixed-major containers)
QUERYLANE_TEST_POSTGRES_IMAGE='postgres:18.6-alpine' \
QUERYLANE_TEST_META_POSTGRES_IMAGE='postgres:19.0-alpine@sha256:8b0ff4cdf221f0c53d7fcda681d3b461be725c492cd881c5ec9c0ad25023f188' \
  go test -count=1 -v -timeout 6m -run 'Integration|RPCSuite' ./integration/rpctest

# 16 instance / 14 instance
QUERYLANE_TEST_POSTGRES_IMAGE='postgres:16.15-alpine' \
  go test -count=1 -v -timeout 6m -run 'Integration|RPCSuite' ./engine/postgres
QUERYLANE_TEST_POSTGRES_IMAGE='postgres:14.24-alpine' \
  go test -count=1 -v -timeout 6m -run 'Integration|RPCSuite' ./engine/postgres
```

Alternatively, `task backend:test:postgres-compatibility` runs **both** `./engine/postgres` and `./integration/rpctest` (a superset of the single-package CI legs) against whichever `QUERYLANE_TEST_POSTGRES_IMAGE` / `QUERYLANE_TEST_META_POSTGRES_IMAGE` pair is set.
