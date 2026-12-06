# Bounded UI investigation decisions

> **Status:** Active maintainer & coding-agent reference
> **Verified against `main`:** `92e33449` (v0.2.0, including `#388`, `#407`, `#416`, `#417`, `#418`, `#419`, `#421`, `#425`, `#426`, `#427`)
> **Verification mode:** Source and contract inspection only; no runtime benchmarks, Lighthouse runs, or CI timing experiments were rerun for this checkpoint.

## ELI5

This record keeps unproved frontend changes out of Querylane and prevents repeated re-litigation of settled trade-offs. Every entry documents what `main` actually does today, which architectural invariants cannot be broken, and the exact evidence required before anyone opens a new investigation.

## Scope and evidence contract

- **Audience:** Maintainers and coding agents deciding whether to open a frontend performance, state, UI primitive, or CI optimization effort.
- **No silent activation:** Nothing in this record enables an experiment, adds a dependency, introduces a persistence store, aliases React, or changes production fetching. Only the lightweight `validate-decision-docs` check runs `scripts/docs-decisions.test.ts` on PRs to catch broken links or stale file references.
- **Evidence boundary:** Source structure is **not** emitted-chunk transfer evidence, runtime timing, memory profiling, usability proof, or CI runner-time savings. Historical observations (such as earlier Chromium hover spot-checks) are retained strictly as context, never as fresh runtime certification.
- **Reopen discipline:** Every future probe must declare its exact base revision, synthetic fixture, execution environment, target metric, and stop threshold before comparing results. Behavior changes require a regression test that fails before the fix.

## Decision summary

| ID | Topic | Disposition | Primary code owners | Concrete reopen trigger |
| --- | --- | --- | --- | --- |
| [Q08](#q08-defer-detail-tab-code-splitting) | Detail-tab code splitting | **Defer** | `explorer-resource-detail.tsx`, `explorer-table-detail.tsx`, `explorer-view-detail.tsx` | Paired cold-transfer & waterfall traces showing avoidable grid bytes in **both** table and view importers |
| [E01](#e01-defer-server-query-persistence) | Server-query cache persistence | **Defer** | `query-client.ts`, `query-policy.ts`, `db-persistence.ts` | Paired reload-vs-warm measurement proving eligible metadata refetches are the bottleneck + approved identity/purge security contract |
| [E02](#e02-defer-another-local-collection-store) | Local collection store for SQL drafts | **Defer** | `sql-workbench-store.ts` | Named draft-search/join workflow that existing Zustand selectors fail on a bounded dataset |
| [E03](#e03-defer-an-alternate-react-renderer) | Alternate React renderer | **Defer** | `main.tsx`, `rsbuild.config.ts`, `frontend/package.json` | Route trace proving React runtime bytes dominate + disposable prototype passing React 19, Compiler, Base UI, UI SDK, and WebMCP checks |
| [E04](#e04-defer-secondary-metadata-staging-until-contention-is-measured) | Staged table-detail metadata fetching | **Defer** | `explorer-table-detail.tsx`, `table-data-query.ts` | Fixed synthetic route trace showing live request contention hurting first usable rows or active-tab readiness |
| [E05](#e05-superseded--keep-the-425-split-column-contract) | List column visibility & layout | **Superseded / Keep split contract** | `list-columns.ts`, `list-layout.ts`, `list-columns-provider.tsx`, `use-table-column-layout.ts` | Narrow/desktop task evidence proving all-columns + horizontal scroll fails an operator workflow enough to reverse `#425` |
| [E06](#e06-defer-chart-zoom-and-gestures) | Metric chart zoom & gestures | **Defer** | `metrics.ts`, `metrics.proto`, `instance-metrics-panel.tsx`, `charts/README.md` | Named incident-window task presets cannot serve + accepted arbitrary-interval, cost-bound, and accessibility contract |
| [E07](#e07-defer-visual-ci-artifact-reuse-until-build-cost-is-measured) | Shared visual-test build artifact in CI | **Defer** | `frontend-ci.yml`, `playwright.config.ts`, `rsbuild.config.ts` | Measured CI build-vs-test phase timings proving net critical-path and runner-second savings after upload/download/verification |
| [E08](#e08-defer-tooltip-primitive-changes-until-font-or-scroll-defect-is-reproduced) | Font-load / scroll overflow tooltip changes | **Defer** | `overflow-tooltip.tsx`, `tooltip.tsx` | Bounded reproduction proving late font load or nested-scroll clipping miscomputes overflow or mispositions popups |
| [E09](#e09-keep-external-pre-paint-theme-initialization) | External pre-paint theme script vs inlining | **Keep** | `theme-init.js`, `theme-provider.tsx`, `rsbuild.config.ts`, `startup.spec.ts` | Cold/warm script-timing measurements proving material FCP cost + reviewed CSP nonce/hash deployment owner |

---

## Q08: Defer detail-tab code splitting

- **Disposition:** `Defer`
- **Current verified baseline on `main`:**
  - [`explorer-resource-detail.tsx`](../../frontend/src/features/data-explorer/explorer-resource-detail.tsx) lazily loads `TableDetail` via `React.lazy` (with `TableDetailLoadingFallback`), while eagerly importing `ViewDetail`.
  - [`explorer-table-detail.tsx`](../../frontend/src/features/data-explorer/explorer-table-detail.tsx) wraps its header and `<Tabs>` inside `<TableDataGrid>`'s render-prop lifetime (`{({ grid, lastFetchedLabel }) => ...}`), and gates the Data panel mount with `useDeferredValue(activeTab)` so the active-tab indicator paints before `react-data-grid` mounts.
  - [`explorer-view-detail.tsx`](../../frontend/src/features/data-explorer/explorer-view-detail.tsx) also statically imports `TableDataGrid`, rendering it only for populated materialized views (`view.isPopulated`, with `allowSqlExport={false}`). Standard views (`StandardViewDetail`) have no Data tab or grid. Materialized views keep `activeTab` in local component state (`useState<MaterializedViewTab>("data")`), whereas table detail syncs with the URL `tab` search param.
  - The [explorer route loader](../../frontend/src/routes/instances/$instanceId/databases/$databaseId/explorer.tsx) invokes `preloadSelectedTableDetail(deps)` before dynamically importing `@/lib/route-data-prefetch`; its [preload selector](../../frontend/src/routes/instances/$instanceId/databases/$databaseId/database-explorer-preload.ts) inspects `{ category, name, schema }` only and does not read `tab`.
- **Evidence & code pointers:**
  - [`explorer-resource-detail.tsx`](../../frontend/src/features/data-explorer/explorer-resource-detail.tsx)
  - [`explorer-table-detail.tsx`](../../frontend/src/features/data-explorer/explorer-table-detail.tsx)
  - [`explorer-view-detail.tsx`](../../frontend/src/features/data-explorer/explorer-view-detail.tsx)
  - [`explorer.tsx`](../../frontend/src/routes/instances/$instanceId/databases/$databaseId/explorer.tsx)
  - [`database-explorer-preload.ts`](../../frontend/src/routes/instances/$instanceId/databases/$databaseId/database-explorer-preload.ts)
- **Non-negotiable constraints:**
  - A table-only lazy body does not prove `TableDataGrid` bytes leave emitted route assets because `explorer-view-detail.tsx` also statically imports `TableDataGrid`.
  - Table URL `tab` deep linking and materialized view's local default-`data` tab are distinct contracts; do not conflate them.
  - Preserve default-data discovery speed, header `lastFetchedLabel` continuity, repeated tab switching lifetime, local pending/error boundaries, and deep links. Moving discovery to render time risks delaying default-data readiness (a hypothesis that must be measured, not guessed).
- **Concrete reopen gate:**
  - Produce exact-revision paired cold-transfer and request waterfall traces demonstrating avoidable grid bytes across **both** `explorer-table-detail.tsx` and `explorer-view-detail.tsx` on non-data routes/tabs. An unrevisioned generated chunk inventory is neither transferred bytes nor a baseline comparison.

---

## E01: Defer server-query persistence

- **Disposition:** `Defer`
- **Current verified baseline on `main`:**
  - [`query-client.ts`](../../frontend/src/lib/query-client.ts) configures a strictly in-memory TanStack `QueryClient` with centralized `QueryCache` / `MutationCache` error reporting and no storage persister.
  - [`query-policy.ts`](../../frontend/src/lib/query-policy.ts) already centralizes freshness (`QUERY_STALE_TIME`: `default: 2m`, `instanceList`/`roleList`/`tableMetadata: 5m`, `tableRows`/`explainPlan`/`immediate: 0`, `static: Infinity`), `gcTime: 5m`, `Code.Unavailable`-only single retry, and `INTENT_PREFETCH_POLICY` (`150ms`).
  - [`db-persistence.ts`](../../frontend/src/lib/db-persistence.ts) persists only per-instance selected `databaseId` in `window.sessionStorage` (`querylane.navigation-selection.v1`), keeping navigation state cleanly separated from server query responses.
- **Evidence & code pointers:**
  - [`query-client.ts`](../../frontend/src/lib/query-client.ts)
  - [`query-policy.ts`](../../frontend/src/lib/query-policy.ts)
  - [`db-persistence.ts`](../../frontend/src/lib/db-persistence.ts)
- **Non-negotiable constraints:**
  - Keep the server-data persistence allowlist empty.
  - Querylane has no built-in user authentication/principal identity yet; an instance ID alone is **not** a user or session security boundary.
  - Object names, schemas, and definitions are not automatically safe to persist in browser storage.
  - Any future design must define endpoint/field sensitivity allowlists, schema versioning, TTL and byte ceilings, verified principal/session-generation scoping, access revalidation, purge on session/access/schema/instance change, cancellation of stale restores/writes, explicit user clear, and bounded recovery from quota/eviction/unavailable/stalled storage.
- **Concrete reopen gate:**
  - Measure reload-to-useful-action versus warm navigation on identical synthetic fixtures under explicit cold/warm profiles. Stop immediately if repeated eligible metadata fetches are not the limiting bottleneck. Do not start implementation until the identity, sensitivity, and purge contract above is explicitly approved.

---

## E02: Defer another local collection store

- **Disposition:** `Defer` (keep existing Zustand `persist` store)
- **Current verified baseline on `main`:**
  - [`sql-workbench-store.ts`](../../frontend/src/features/sql-workbench/sql-workbench-store.ts) persists database-scoped (`${instanceId}/${databaseId}`) SQL tabs/drafts, saved queries, and bounded run history (`MAX_HISTORY_ENTRIES = 100`) to `localStorage` (`querylane.sql-workbench.v1`, `version: 0`) using Zustand's [`persist` middleware](https://zustand.docs.pmnd.rs/reference/middlewares/persist.html).
  - Persistence uses a custom `debouncedLocalStorage()` adapter (`250ms` debounce with `pagehide` flush) to keep serialization off the keystroke path.
  - Debounced writes (`debouncedLocalStorage`) landed in `#334`, persistence hardening landed in `#379` (unparseable-payload backup under `${name}.recovery` before a fresh workspace can overwrite it, `storedWorkbenchSchema`, `globalThis` `pagehide` flush, and the persistent `reportInMemorySqlWork` warning toast), and `#418` migrated schema validation to `zod/mini`.
- **Evidence & code pointers:**
  - [`sql-workbench-store.ts`](../../frontend/src/features/sql-workbench/sql-workbench-store.ts)
  - [`frontend/AGENTS.md`](../../frontend/AGENTS.md)
  - [`frontend/src/components/querylane-ui/README.md`](../../frontend/src/components/querylane-ui/README.md)
- **Non-negotiable constraints:**
  - Preserve Zustand `persist` for local workbench state and ConnectRPC/TanStack Query as the sole owner of server state. Do not add a second local collection library or maintain a duplicate SQL draft copy.
  - SQL drafts can contain secrets or sensitive literals; keep SQL workbench content hidden from WebMCP/agent history (`data-agent-hidden`).
  - Long-term multi-user saved-query sharing belongs server-side once Querylane has user identity, not in a heavier browser database layer.
- **Concrete reopen gate:**
  - Identify a concrete local draft-search or cross-entity join task that existing Zustand selectors fail on a bounded benchmark dataset. Any candidate comparison must measure startup hydration, retained heap, disk bytes, edit latency, cross-tab conflict handling, export/deletion/recovery, and blocked-storage/schema-upgrade behavior, and revalidate current library APIs rather than relying on historical research.

---

## E03: Defer an alternate React renderer

- **Disposition:** `Defer` (keep native React)
- **Current verified baseline on `main`:**
  - [`frontend/package.json`](../../frontend/package.json) pins native `react` `19.3.1` and `react-dom` `19.3.1`.
  - [`main.tsx`](../../frontend/src/main.tsx) runs `initializeUiObservation()` before `createRoot(rootElement, createReactRootErrorHandlers()).render(<StrictMode>...)`.
  - [`rsbuild.config.ts`](../../frontend/rsbuild.config.ts) compiles through `@rsbuild/plugin-react` with global React Compiler (`reactPerformanceMode.compiler`), TanStack Router `autoCodeSplitting: true`, Rsdoctor bundle contracts, and [`check-bundle-budget.ts`](../../frontend/scripts/check-bundle-budget.ts) (core gzip cap `1105 KiB`, initial cap `450 KiB`).
  - Production code directly relies on React 19 runtime semantics: `useDeferredValue` in [`explorer-table-detail.tsx`](../../frontend/src/features/data-explorer/explorer-table-detail.tsx), `useEffectEvent` and `useSyncExternalStore` in [`result-data-grid.tsx`](../../frontend/src/components/data-grid/table-data-grid/result-data-grid.tsx), React 19 ref-callback cleanups in [`overflow-tooltip.tsx`](../../frontend/src/components/ui/overflow-tooltip.tsx), `use()` context reads in [`list-columns.ts`](../../frontend/src/lib/list-columns.ts), plus the `#417`/`#426` Base UI `1.9.0` + `@ui-sdk/react` (`0.1.0-beta.13`) + passive Base UI agent adapters ([`base-ui-adapter.tsx`](../../frontend/src/features/ui-agent/base-ui-adapter.tsx)) + page-level observation ([`ui-observation.ts`](../../frontend/src/features/agent-drafts/ui-observation.ts)) + native WebMCP stack.
- **Evidence & code pointers:**
  - [`main.tsx`](../../frontend/src/main.tsx)
  - [`rsbuild.config.ts`](../../frontend/rsbuild.config.ts)
  - [`frontend/package.json`](../../frontend/package.json)
  - [`check-bundle-budget.ts`](../../frontend/scripts/check-bundle-budget.ts)
  - [`base-ui-adapter.tsx`](../../frontend/src/features/ui-agent/base-ui-adapter.tsx)
  - [`ui-observation.ts`](../../frontend/src/features/agent-drafts/ui-observation.ts)
  - [`agent-drafts.spec.ts`](../../frontend/e2e/tests/agent-drafts.spec.ts)
- **Non-negotiable constraints:**
  - Native React remains production; no renderer alias, alternate build mode, or runtime switch is added.
  - Historical third-party bundler/compat docs do not establish Rsbuild + React Compiler + Base UI 1.9 + UI SDK compatibility.
  - Any candidate that duplicates native React in emitted chunks or breaks scheduler, portal/focus, error-handler, or WebMCP semantics is an immediate stop.
- **Concrete reopen gate:**
  - First prove via exact-revision route attribution that React renderer bytes dominate a real route budget. Only then evaluate a version-pinned disposable spike covering React Compiler output, React 19 primitives (`useDeferredValue`, `useEffectEvent`, ref cleanups, `createRoot` error handlers), Base UI 1.9 portals/focus, UI SDK hooks/draft history, native WebMCP E2E (`agent-drafts.spec.ts`), TanStack Router lazy navigation, and diagnostics, comparing paired bytes and interactions.

---

## E04: Defer secondary-metadata staging until contention is measured

- **Disposition:** `Defer`
- **Current verified baseline on `main`:**
  - [`explorer-table-detail.tsx`](../../frontend/src/features/data-explorer/explorer-table-detail.tsx) initiates 6 table-metadata queries up front (`useListTableColumnsQuery`, `useListTableConstraintsQuery`, `useListTableIndexesQuery`, `useListTablePoliciesQuery`, `useListTableTriggersQuery`, `useGetTablePartitionMetadataQuery`) with `staleTime: QUERY_STALE_TIME.static`.
  - Those queries are shared between tab-count badges (which stay `undefined` until loaded rather than fabricating `0`) and tab panels: `ColumnsTab` requires columns + constraints + indexes; `KeysTab` (`deriveTableKeyRows`) requires constraints + indexes; grid `foreignKeyReferences` (`deriveForeignKeyReferences`) requires constraints; `DefinitionTab` consumes all 6.
  - [`table-data-query.ts`](../../frontend/src/features/data-explorer/table-data/table-data-query.ts) gates `useListTableColumnsQuery` behind `shouldLoadColumnCatalog` (true only when `selectedColumns`, sorting, or filters must be validated), so an unfiltered, unsorted row request does not wait on the column catalog.
  - [`list-response-read-masks.md`](../adr/list-response-read-masks.md) explicitly keeps table-detail metadata endpoints unprojected (complete responses); UI column hiding does not make those endpoints projected or cheaper in PostgreSQL.
- **Evidence & code pointers:**
  - [`explorer-table-detail.tsx`](../../frontend/src/features/data-explorer/explorer-table-detail.tsx)
  - [`columns-tab.tsx`](../../frontend/src/features/data-explorer/explorer-table-detail/columns-tab.tsx)
  - [`table-data-query.ts`](../../frontend/src/features/data-explorer/table-data/table-data-query.ts)
  - [`list-response-read-masks.md`](../adr/list-response-read-masks.md)
- **Non-negotiable constraints:**
  - Preserve shared query identities so tab counts never drift from panel content.
  - Never replace unknown/loading/failed counts with a fake `0`.
  - Keep active-tab immediate dependencies (including foreign-key constraint references for the Data grid and constraints + indexes for Columns/Keys) intact, and preserve refresh/error recovery behavior.
- **Concrete reopen gate:**
  - Capture a live trace on one fixed synthetic route comparing first usable rows, active-tab readiness, request concurrency, and unknown/loading/failed badge transitions. Artificial mock delays alone do not prove live backend or browser-connection contention. Stop without changing production fetching if no limiting resource or worthwhile paired delta exists.

---

## E05: Superseded — keep the `#425` split column contract

- **Disposition:** `Superseded / Keep current split contract`
- **Historical evolution (`#388` → `#407` → `#425`):**
  1. **`#388`** originally introduced shared list column visibility, a list "Columns" selector (`ui/list-column-selector.tsx`), and root URL `columns` state across tabular lists.
  2. **`#407`** (`55da4851`) extended the shared URL provider with URL-backed column ordering (`columnOrder`), row sorting (`listSort`), and inline column layouts.
  3. **`#425`** (`2c76f91c`, `feat(frontend): redesign overviews and remove list column picker`) **intentionally removed the list "Columns" visibility selector everywhere** (deleting `frontend/src/components/ui/list-column-selector.tsx`) and dropped "Hide column" from SQL workbench results, while preserving URL-backed sorting/ordering on lists and keeping the Data Explorer row grid's dedicated Columns popover intact.
- **Current verified baseline on `main`:**
  - **Standard lists (`DataTable`):** [`list-columns.ts`](../../frontend/src/lib/list-columns.ts) (`useListColumnSelection`) always exposes every column (`visibleIds: columnOrder`), ignoring stale `?columns=` bookmarks while retaining URL-backed header drag reordering (`columnOrder`) and sorting (`listSort`) via [`list-columns-provider.tsx`](../../frontend/src/components/list-columns-provider.tsx) and [`list-layout.ts`](../../frontend/src/lib/list-layout.ts). Both [`ui/data-table.tsx`](../../frontend/src/components/ui/data-table.tsx) and [`querylane-ui/data-table.tsx`](../../frontend/src/components/querylane-ui/data-table.tsx) (including [`columns-tab.tsx`](../../frontend/src/features/data-explorer/explorer-table-detail/columns-tab.tsx) keyed as `data-explorer-table-columns`) render all columns with no "Columns" button.
  - **SQL results:** [`sql-results-grid.tsx`](../../frontend/src/features/sql-workbench/sql-results-grid.tsx) spreads `staticColumnLayout(resultColumns)` into [`result-data-grid.tsx`](../../frontend/src/components/data-grid/table-data-grid/result-data-grid.tsx) (no `setColumnVisibility`, no "Hide column" item) while layering presentation-only URL-backed column reordering (`columnOrder`) and client-side row sorting (`listSort`) via `useListColumnSelection("sql-results", ...)` and `useListSorting("sql-results", ...)`.
  - **Data Explorer row grid (tables & populated materialized views):** [`use-table-column-layout.ts`](../../frontend/src/components/data-grid/table-data-grid/use-table-column-layout.ts), [`columns-popover.tsx`](../../frontend/src/components/data-grid/table-data-grid/columns-popover.tsx), and [`data-grid-toolbar.tsx`](../../frontend/src/components/data-grid/table-data-grid/data-grid-toolbar.tsx) intentionally **retain** the dedicated "Columns" ("Manage columns") popover, URL-backed `columns` + `columnOrder` (`table-data:${tableName}`), personal layout persistence in [`table-column-layout-settings.ts`](../../frontend/src/features/user-settings/table-column-layout-settings.ts), and opt-in visible-column SQL projection (`fetchVisibleColumns`).
  - **Contract tests:** [`list-columns-provider.integration.test.tsx`](../../frontend/src/components/list-columns-provider.integration.test.tsx) explicitly verifies `"lists show every column, even with a stale column selection in the URL"`, and [`list-column-selection.spec.ts`](../../frontend/e2e/tests/list-column-selection.spec.ts) verifies zero list "Columns" buttons, stale-bookmark tolerance, surviving `listSort`, and the Data Explorer row grid's `Manage columns` flow.
  - **Note on earlier ADRs:** [`frontend-url-state-policy.md`](../adr/frontend-url-state-policy.md) and [`list-response-read-masks.md`](../adr/list-response-read-masks.md) still contain pre-`#425` text describing list-table column hiding; `#425` and the current code/test contracts supersede list-table hiding while leaving read-mask payload contracts and Data Explorer grid visibility intact.
- **Evidence & code pointers:**
  - [`list-columns.ts`](../../frontend/src/lib/list-columns.ts)
  - [`list-layout.ts`](../../frontend/src/lib/list-layout.ts)
  - [`list-columns-provider.tsx`](../../frontend/src/components/list-columns-provider.tsx)
  - [`ui/data-table.tsx`](../../frontend/src/components/ui/data-table.tsx)
  - [`querylane-ui/data-table.tsx`](../../frontend/src/components/querylane-ui/data-table.tsx)
  - [`columns-tab.tsx`](../../frontend/src/features/data-explorer/explorer-table-detail/columns-tab.tsx)
  - [`use-table-column-layout.ts`](../../frontend/src/components/data-grid/table-data-grid/use-table-column-layout.ts)
  - [`columns-popover.tsx`](../../frontend/src/components/data-grid/table-data-grid/columns-popover.tsx)
  - [`data-grid-toolbar.tsx`](../../frontend/src/components/data-grid/table-data-grid/data-grid-toolbar.tsx)
  - [`sql-results-grid.tsx`](../../frontend/src/features/sql-workbench/sql-results-grid.tsx)
  - [`result-data-grid.tsx`](../../frontend/src/components/data-grid/table-data-grid/result-data-grid.tsx)
  - [`table-column-layout-settings.ts`](../../frontend/src/features/user-settings/table-column-layout-settings.ts)
  - [`list-columns-provider.integration.test.tsx`](../../frontend/src/components/list-columns-provider.integration.test.tsx)
  - [`list-column-selection.spec.ts`](../../frontend/e2e/tests/list-column-selection.spec.ts)
  - [`frontend-url-state-policy.md`](../adr/frontend-url-state-policy.md)
  - [`list-response-read-masks.md`](../adr/list-response-read-masks.md)
- **Non-negotiable constraints:**
  - Do **not** re-introduce a list-table "Columns" visibility picker or SQL-result "Hide column" control casually; `#425` removed them deliberately.
  - Preserve URL-backed `columnOrder` and `listSort` on shared lists, and preserve stale `?columns=` bookmark fallback so old shared URLs never render an empty or broken table.
  - Preserve the Data Explorer row grid's `Manage columns` popover, URL override semantics, personal layout fallback, and opt-in visible-column SQL projection without adding another persistence store.
- **Concrete reopen gate:**
  - Only reopen list-table column hiding with concrete narrow- and desktop-viewport operator task evidence proving that always-visible columns + horizontal scrolling materially impairs a named workflow and justifies reversing `#425`, while preserving filtering/sorting, dependency-safe response fields, and stale-URL resilience.

---

## E06: Defer chart zoom and gestures

- **Disposition:** `Defer`
- **Current verified baseline on `main`:**
  - [`metrics.proto`](../../proto/querylane/console/v1alpha1/metrics.proto) defines `MetricsService.QueryMetrics` over an absolute half-open `google.type.Interval` (`[start_time, end_time)`), server-clamped `Points.step` (authoritative per series), an optional request `comparison` (`google.protobuf.Duration` offset) that populates each `MetricSeries.delta` (`TrendDelta`), and a separate shifted-window `QueryMetrics` request for previous-period overlay curves.
  - [`metrics.ts`](../../frontend/src/lib/metrics.ts) builds requests from fixed trailing presets (`1h`, `6h`, `24h`, `7d` in `METRIC_RANGES`) via `buildInstanceMetricsInput`, `buildPreviousInstanceMetricsInput`, and `buildDatabaseMetricsInput`.
  - [`instance-metrics-panel.tsx`](../../frontend/src/components/console-pages/instance-metrics-panel.tsx) (redesigned in `#425`) and the shared chart kit ([`charts/README.md`](../../frontend/src/components/charts/README.md)) own rendering on `@tanstack/charts` `1.5.0` (SVG-only, lazy-loaded via `metric-chart.tsx`, `145 KiB` deferred gzip cap in [`check-bundle-budget.ts`](../../frontend/scripts/check-bundle-budget.ts), which explicitly rejects Canvas, motion, spring, and `d3-scale` imports in chart chunks).
- **Evidence & code pointers:**
  - [`metrics.ts`](../../frontend/src/lib/metrics.ts)
  - [`metrics.proto`](../../proto/querylane/console/v1alpha1/metrics.proto)
  - [`instance-metrics-panel.tsx`](../../frontend/src/components/console-pages/instance-metrics-panel.tsx)
  - [`charts/README.md`](../../frontend/src/components/charts/README.md)
  - [`check-bundle-budget.ts`](../../frontend/scripts/check-bundle-budget.ts)
- **Non-negotiable constraints:**
  - Preset helpers do not establish safe arbitrary start/end input, retention boundaries, or read-cost bounds against the meta database.
  - No wheel zoom, drag brush, or chart-gesture library is enabled.
  - Any future chart interaction must respect `charts/README.md` portability/SVG/gap/accessibility invariants and `check-bundle-budget.ts` chart contracts, and must coordinate with current chart ownership.
- **Concrete reopen gate:**
  - Name a concrete incident-investigation task that trailing presets cannot serve. First specify and validate the arbitrary-interval contract: explicit start/end, time zone semantics, fixed historical (non-rolling) refresh behavior, same-length comparison overlay, stale-response exclusion, and backend point/read-cost bounds. Only after that interval contract is accepted may controls be evaluated — and any pointer gesture additionally requires pointer cancellation, Escape/focus recovery, touch-scroll safety, and full keyboard alternatives.

---

## E07: Defer visual CI artifact reuse until build cost is measured

- **Disposition:** `Defer`
- **Current verified baseline on `main`:**
  - [`.github/workflows/frontend-ci.yml`](../../.github/workflows/frontend-ci.yml) runs `Frontend Visual (${{ matrix.shard }}/3)` across 3 shards in `mcr.microsoft.com/playwright:v1.66.0-noble`, plus separate `Frontend E2E` (same Playwright image) and `Frontend Build` (Rsbuild/Rspack cache, production bundle budgets, Rsdoctor contracts, full React Doctor), aggregated by the required `Frontend Quality Gate`.
  - [`playwright.config.ts`](../../frontend/e2e/playwright.config.ts) shares a local preview server across projects in one run via the `ui-preview` dependency. It supports `QUERYLANE_E2E_SKIP_BUILD` to skip `QUERYLANE_VISUAL_HARNESS=1 bunx rsbuild build` and directly run `bun run preview`, but does **not** supply a shared artifact producer or artifact-identity verification.
  - [`rsbuild.config.ts`](../../frontend/rsbuild.config.ts) adds a test-only `visual` entry (`./src/visual-harness/main.tsx`) when `QUERYLANE_VISUAL_HARNESS=1`, so visual-harness output is not interchangeable with the independent production build audited by `Frontend Build`.
- **Evidence & code pointers:**
  - [`frontend-ci.yml`](../../.github/workflows/frontend-ci.yml)
  - [`playwright.config.ts`](../../frontend/e2e/playwright.config.ts)
  - [`rsbuild.config.ts`](../../frontend/rsbuild.config.ts)
  - [`frontend/quality/README.md`](../../frontend/quality/README.md)
- **Non-negotiable constraints:**
  - Configured build invocation counts are not measured CI time savings.
  - Visual harness artifacts are never valid substitutes for production bundle-budget or route-byte measurements.
  - Keep canonical Linux Playwright pixel baselines, strict `Frontend Quality Gate` aggregation, independent production builds, and existing bundle caps intact.
- **Concrete reopen gate:**
  - Measure existing CI build-phase vs test-phase timings across representative runs. Only if redundant harness builds are material, compare against a single same-revision, same-lockfile/config/environment producer including upload, download, extraction, shard readiness delay, runner-seconds, and total critical path. Stop if transfer overhead or variance erases the gain. Any accepted producer must verify complete identity-checked harness assets (including `/theme-init.js`) and fail closed on missing or mismatched output.

---

## E08: Defer tooltip primitive changes until font or scroll defect is reproduced

- **Disposition:** `Defer`
- **Current verified baseline on `main`:**
  - [`overflow-tooltip.tsx`](../../frontend/src/components/ui/overflow-tooltip.tsx) observes overflow via a React 19 ref callback (`observeOverflow`) using `ResizeObserver` and a `> 1` px check on `scrollWidth - clientWidth` / `scrollHeight - clientHeight`, rendering `<TooltipTrigger render={trigger} />` only when `hasTooltipContent && (forceTooltip || isOverflowing)`. It does not subscribe to `document.fonts`.
  - [`tooltip.tsx`](../../frontend/src/components/ui/tooltip.tsx) wraps `@base-ui/react/tooltip` (`1.9.0`), delegating positioning to [Base UI's `Tooltip.Positioner`](https://base-ui.com/react/components/tooltip#positioner) inside `TooltipPrimitive.Portal` (`aria-label="Contextual help" role="region"`) and using `data-querylane-slot` styling hooks.
  - Since `#417`, `src/components/ui` and `src/components/querylane-ui` are locally maintained Base UI `1.9.0` + UI SDK `beta.13` facades subject to full Biome, typed Oxlint, shadcn, React Doctor, and compiler gates ([`querylane-ui/README.md`](../../frontend/src/components/querylane-ui/README.md)).
- **Evidence & code pointers:**
  - [`overflow-tooltip.tsx`](../../frontend/src/components/ui/overflow-tooltip.tsx)
  - [`tooltip.tsx`](../../frontend/src/components/ui/tooltip.tsx)
  - [`querylane-ui/README.md`](../../frontend/src/components/querylane-ui/README.md)
- **Non-negotiable constraints:**
  - Missing wrapper CSS or the absence of a `document.fonts` listener does not establish a user-visible bug. Historical Chromium light/dark hover checks verified ordinary truncation only — not delayed font swaps or clipped scroll anchors — and were not rerun for this checkpoint.
  - Base UI owns tooltip keyboard, focus, and popup positioning; never stack a second positioning or popup state machine over it or incidentally fork shared primitives.
- **Concrete reopen gate:**
  - Build a bounded test fixture controlling late loading of an existing project font and proving that the measured overflow threshold changes after initial measurement, or reproducing mispositioning with multiline/long tokens, nested scrolling, or fully clipped anchors. Verify readable popup bounds, Escape/focus behavior, and `ResizeObserver` cleanup. Stop without production edits if no defect reproduces.

---

## E09: Keep external pre-paint theme initialization

- **Disposition:** `Keep`
- **Current verified baseline on `main`:**
  - [`theme-init.js`](../../frontend/public/theme-init.js) runs synchronously before React, reading `localStorage.getItem("querylane-ui-theme")` (falling back to `"system"` if storage throws), resolving `matchMedia("(prefers-color-scheme: dark)")` with a `"light"` fallback, and setting `document.documentElement`'s class and `style.colorScheme`.
  - [`rsbuild.config.ts`](../../frontend/rsbuild.config.ts) injects `<script src="/theme-init.js">` as an intentionally parser-blocking head script (`append: false`, `head: true`, `publicPath: false`) so strict same-origin CSP requires no `'unsafe-inline'`.
  - [`theme-provider.tsx`](../../frontend/src/theme-provider.tsx) (updated in `#417`) binds runtime theme state through `@ui-sdk/core` (`createColorScheme` + `createLocalStorage`) and `@ui-sdk/react/preferences` (`usePreference`), keeping `querylane-ui-theme`, `html` classes, cross-tab sync, and `color-scheme` aligned after React mounts.
  - [`startup.spec.ts`](../../frontend/e2e/tests/startup.spec.ts) covers four distinct startup contracts: (1) pre-paint rendering and post-mount React handoff (`holdReact`) under an enforcing test CSP (`script-src 'self'; object-src 'none'; base-uri 'self'`) across light/dark, desktop/mobile, and saved/system/missing/invalid/blocked storage; (2) a pre-React-only fallback to `"light"` when `matchMedia` is absent (deliberately stubbing `/static/js/**` so React does not execute); (3) single primary font preload verification; and (4) a separate no-JS fallback test.
- **Evidence & code pointers:**
  - [`theme-init.js`](../../frontend/public/theme-init.js)
  - [`theme-provider.tsx`](../../frontend/src/theme-provider.tsx)
  - [`rsbuild.config.ts`](../../frontend/rsbuild.config.ts)
  - [`startup.spec.ts`](../../frontend/e2e/tests/startup.spec.ts)
  - [`querylane-ui/README.md`](../../frontend/src/components/querylane-ui/README.md)
- **Non-negotiable constraints:**
  - Defer script inlining; keep `/theme-init.js` external.
  - The E2E test CSP verifies the contract under an enforcing same-origin policy, **not** deployed reverse-proxy/ingress headers.
  - Never introduce `'unsafe-inline'` or downgrade enforcement to report-only.
  - Keep `theme-init.js` and `ThemeProvider` (`createColorScheme` + `querylane-ui-theme`) strictly aligned.
- **Concrete reopen gate:**
  - Measure cold and warm `/theme-init.js` request cost and FCP impact under a declared deployment, cache, and network profile. Stop if the request cost is not material. Any inline proposal additionally requires deployment-layer ownership, a reviewed CSP nonce or SHA hash generation design, and unchanged restrictive startup E2E coverage.

---

## Reopening protocol

1. **One question, one owner:** Pick a single ID (`Q08` or `E01`–`E09`) and assign one clear owner.
2. **Declare thresholds up front:** State the exact base revision, synthetic non-sensitive fixture, target metric, worthwhile threshold, and stop condition before writing code.
3. **Keep production defaults intact:** Do not enable unverified flags, dependencies, or workflow changes speculatively.
4. **Preserve truth and boundaries:** Keep error surfaces, permission limits, unknown counts, loaded-versus-global scope, WebMCP secret/hidden markers, and missing-evidence disclosures intact. Existing contract tests establish a baseline, not proof of measured benefit for an unimplemented experiment.
5. **Reversibility:** This document records governance only; reverting or updating it requires no application state migration.
