# @querylane/frontend

## 0.2.1

### Patch Changes

- 1ba8a36: Update the chart engine and adopt date-aware metric axes without changing local time labels.

## 0.2.0

### Minor Changes

- 2aab06a: Show PostgreSQL 19 cumulative lock statistics, current autovacuum priorities, and standby recovery state with explicit unavailable/permission states. Preserve virtual versus stored generated columns and constraint enforcement metadata, and display unknown replication values without inventing zero lag.

  Show native scan I/O and generated or supplied planner advice in the query plan explorer when PostgreSQL reports them.

- 560ed7e: Ship Querylane as native packages: release binaries for Linux and macOS (amd64, arm64), `.deb` and `.rpm` packages with a hardened systemd unit, and a Homebrew formula (`brew install querylane/tap/querylane`, with `brew services`). Downloads carry checksums, SBOMs and GitHub build attestations. The binary now listens on `127.0.0.1` by default (the container image still listens on all interfaces), `querylane --version` reports the release version, and embedded-PostgreSQL installs generate their instance secret key on first start, so passwords entered in the UI can be saved without manual setup. The setup wizard only offers embedded PostgreSQL where it can run, so the container image no longer shows an option that fails. The quick start and the Helm chart's evaluation database now use PostgreSQL 18; the runtime image moves to Debian 13 distroless.
- 55da485: Bookmark and share list sorting, visible columns and native-grid column order while keeping the compact column picker. Shared grid visibility overrides personal preferences, including explicitly showing all columns. Preserve column-header alignment and sort received SQL timestamps and non-finite numbers consistently. Table-data grids sort on the server; SQL results sort only received values, without rewriting or rerunning the statement. Keep column pickers inline with filters and result actions instead of adding a separate toolbar row.
- f299278: Choose visible columns in metadata lists and share or bookmark the selection in the URL. Table data column selections also follow shared URLs. SQL result columns can be hidden without changing or rerunning the statement. Catalog lists request dependency-safe response projections, with separate cache entries for different read masks.
- e719659: Add operator search, navigable findings and ranked self-time analysis to the spatial query-plan workspace. Preserve linked map, inspector and focus navigation. Avoid misleading row-estimate warnings for bitmap operations and findings on operators that never ran.
- 1defe61: Keep shadcn/ui and Tailwind on Base UI 1.9.0, enhance them with UI SDK beta.13 and all seven public React hooks, and add opt-in, approval-gated browser agent access with credential redaction and hidden query data.

  Add source-aware instance draft coordination, tab-local non-secret history with preview/keep/revert and agent-only undo, accessible revision navigation, and real browser-native WebMCP verification. Saving and destructive operations remain manual.

  Preserve generic control discovery with explicit passive Base UI adapters, source-aware cancellation, safe portaled metadata, exact multi-selection, and async completion/refusal reporting. Base UI remains the single owner of native keyboard, focus, popup, and selection behavior.

  Data Explorer row navigation accepts localized decimal digits through the UI SDK number parser while keeping the existing Base UI input and row bounds.

  Edit Data Explorer’s list filters as tokens: paste comma-separated values, remove individual values, and apply with Enter. Existing filter serialization stays compatible.

### Patch Changes

- 61302e2: Give the repository link a stable accessible name, improve selected-reference and schema-document contrast, and make overflowing SQL snippets keyboard-scrollable without adding tab stops to fitting snippets.
- 274ccf7: Refresh frontend dependencies and quality tools, preserving the pinned Bun runtime and happy-dom 21. Use Node 26.13.0 LTS consistently for development, CI, and the canonical Playwright runner.

  Review the new React Doctor rule, preserve effect-local cancellation and interaction state under stricter compiler checks, and replace deprecated Lucide aliases without changing their icons. Preserve native shadcn registry output. Raise only the core gzip cap from 1043 to 1045 KiB for the refreshed dependencies; keep every other budget and fatal quality check unchanged.

- 07bc6e0: Let operators emphasize Disk I/O series using accessible legend controls while retaining every value, geometry and previous-period inspection; Escape resets emphasis.
- 6c08093: Reduce browser downloads and documentation runtime dependencies, and harden build tooling while preserving validation, saved queries, and SQL highlighting.
- 427a3a5: Reduce web-font payloads with committed, manually generated subsets while preserving existing rendering, fallback fonts, and font-display behavior.
- 631f34a: Update Zod and the shadcn registry tooling to patched releases. Record version-scoped, expiring exceptions for dependency advisories outside the frontend's current execution paths.
- 03e61c9: Refresh frontend dependencies and improve accessible names for navigation, database selectors, and query-plan controls. Keep React Flow attribution visible with the updated graph library.

  Enforce immutable pure inputs, explicit exported value contracts, feasible conditions, and stable component definitions. Include the Playwright preset explicitly and reject rule-policy or delegated-owner drift without weakening test checks.

  Protect source coverage and effective compiler strictness from hidden overrides or inherited exclusions. Keep platform state outside pure value helpers and verify agent edits cannot format unrelated or external files.

  Upgrade Biome to 2.6.4 and enforce seven additional compatible rules for array mutation results, recursion, loop conditions, flattening depths, immediate expressions, console spacing, and YAML keys. Preserve nullable external contracts and leave unused-framework checks disabled.

- 4572a5c: Warm SQL and workbench route code on supported navigation intent without speculative data requests, honoring offline and data-saving guards.
- 8372db4: Associate onboarding input labels and errors with generated IDs when no explicit ID is supplied, preserving accessible names and descriptions.
- 4889ff8: Harden UI validation and async error handling alongside stricter lint and compiler checks. Invalid saved SQL work now produces a visible warning and a separate recovery copy instead of replacing current drafts with malformed data; if that copy exceeds browser storage quota, the original bytes stay intact and new work is explicitly marked as memory-only. Protobuf validation failures no longer pass as valid messages.
- 7769192: Update monitoring charts to TanStack Charts 1.1, retaining their existing layout, tooltips, and keyboard navigation.
- 04b9ff3: Restore registry sync by separating Querylane-owned controls from native shadcn output. Keep the sidebar's popup-search combobox
  and horizontal navigation drawer in Querylane's owned UI layer, with unchanged
  consumer props, keyboard behavior and layout. Existing imports for these custom
  families move from `@/components/ui/{combobox,drawer}` to
  `@/components/querylane-ui/{combobox,drawer}`. Unused registry alternatives are not
  shipped alongside the owned implementations. No dependency upgrade or visual redesign.

  Import the existing `createComboboxItems` helper directly from
  `@/components/querylane-ui/combobox-items`.
