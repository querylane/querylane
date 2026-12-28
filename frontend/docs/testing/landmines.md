# Landmines in Querylane UI

People and coding agents run the same checks. In `frontend/`, use `bun run format` for safe fixes, `bun run lint` for policy checks, and `task quality:gate` before pushing. CI also runs on drafts.

## One policy, two pins

[Ultracite 8.4.2](https://www.ultracite.ai/changelog/ultracite-8-4-2) supplies the core, React, shadcn and Playwright presets. We retain 8.3.2’s `performance/noJsxPropsBind` error. Ultracite’s optional adapter enables 25 of 34 [Landmines 0.4.0](https://github.com/interfere-inc/landmines) rules by default. [Oxlint](../../oxlint.config.ts) loads it directly and sets all **34** rules to error. The [inventory](../../quality/rule-inventory.json) verifies the installed catalog, version, binding and severity. No Landmines allowlists or MSW dependency. The [preset check](../../quality/README.md#preset-coverage) requires every upstream error, even if the inventory is edited alongside the config.

- **Testing:** exercise real implementations. No mocks, artificial waits, blind polling, skipped assertions, retries or timeout overrides. Wait for a request, a completion signal, or visible state. Put suite-wide tool startup in `beforeAll`, not the timed test body. The strict-MSW rule is active; it does not require MSW. Querylane rejects MSW imports.
- **Structure:** group related modules by domain, not repeated filename prefixes. Limit a source file to 500 lines and six exports, and a directory to 20 files. Import implementations directly. Keep package exports explicit. Use [Task](../../Taskfile.yaml) for workflows and [quality/](../../quality/) for tooling. Keep executable scripts out of `.github/`.
- **Source:** let TypeScript infer implementation returns. Use typed values or `satisfies` for contracts. Use the formatter for statement spacing. Store design rationale in documentation.

Lint checks structure, not the value of an assertion. Prefer a test that fails when a user-visible outcome, database request or authorization boundary changes. Do not count deleted lines as a speedup.

## How tests reach CI

[Shared patterns](../../quality/testing/test-patterns.ts) connect lint to Rstest and Playwright. Colocate module tests. Name shared inputs `*.fixture.ts` and support `*.test-utils.ts`.

| Location and suffix | Owner | Run from `frontend/` |
| --- | --- | --- |
| `src/` or `quality/` · `.unit.test.ts(x)` | Transformations and policy | `task test:unit` |
| `src/` · `.integration.test.ts(x)` | Transport, hooks and state | `task test:integration` |
| `src/` · `.browser.test.ts(x)` | Chromium interactions | `task test:browser` |
| `e2e/journeys/` · `.e2e.test.ts` | Workflows, accessibility and performance | `task test:e2e:ci` |
| `e2e/visual/` · `.e2e.test.ts` | Real routes in both themes | `task test:visual:container` |
| `e2e/docs/` · `.e2e.test.ts` | Built documentation | `task test:docs` |

The Querylane plugin rejects uncollected names like `foo.test.ts` and `foo.e2e.ts`, Rstest mocking controls, production imports of test support, and local runner overrides. Rstest requires an assertion in each test. Lint rejects skips through the test context, including parameterized cases. The app and docs Playwright configurations must reject retries and flaky runs, including per-project overrides.

## Boundaries

Use the [loopback HTTP fixture](../../e2e/README.md) with real Connect clients. Unregistered requests fail. For example, assert the projected columns in `ReadRows`, not just a hidden grid column. To prove a sort or draft reload never reruns SQL, observe `ExecuteQuery` at the wire. Leave backend authorization and PostgreSQL semantics to backend tests.

The [Explorer benchmark](../performance.md) attaches observed latency and payload to the Playwright report. The reporter enforces budgets after measurement. Ordinary tests never assert elapsed time.

## RPC invariants

The default RPC deadline is 30 seconds, matching the backend's row-read statement deadline. The long-running deadline is 90 seconds, leaving room for the backend's 60-second EXPLAIN ANALYZE ceiling. Both real transports share one four-slot semaphore per user-managed instance for scoped unary RPCs, so one unresponsive instance cannot monopolize browser connections. Console and onboarding calls bypass that semaphore. Keep error handling outside it so queued failures normalize and report the same way as dispatched failures.

SQL editor validation shares the instance semaphore with Run and Explain. Its cache keys include validator scope and statement text; failed checks do not populate the cache.

## Request lifetimes

- **Explorer:** Routes can prefetch column metadata, never rows. Only an active Data tab owns the row request, its projection, and its refresh timer. The drawer can display a truncated value, but Copy and Download require the complete value. A partial expansion keeps the original token for the larger transfer.
- **Instance overview:** The shell refreshes instance details once. Refresh respects the same permissions as initial load. Live activity and historical metrics have separate grants. A refresh that crosses a minute changes both metrics windows once. Configuration can reuse a permitted extension count without fetching it again.
- **Agent edits:** Keep the configuration form interactive while draft history loads. Only approval waits for the recorder, so Undo includes the first agent edit.
- **Workbench:** The editor needs SQL access, not catalog access. Mount schema controls and fetch completions only when catalog reads are allowed. Run and Explain own independent requests per tab. Cancel shows feedback. Closing or replacing a request releases ownership before aborting, so a late reply cannot restore the old result.
- **New instance:** Registration requires both Test and Create. A failed instance list does not block the form. After creation, check current grants before discovering databases or navigating. Test and Create share a lock acquired before validation. A connection edit invalidates an in-flight verification, even if the original value is restored.
- **Setup:** repeated retries share one pending watch. Leaving the wizard aborts the stream, clears the backoff timer and releases callers. Canceled requests leave the instance queue immediately.
