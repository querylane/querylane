# Querylane Playwright tests

Playwright runs the built frontend in Chromium. Backend integration tests own PostgreSQL behavior and API correctness; Playwright owns workflows where browser state, navigation, or the Connect wire contract matters.

- `journeys/**/*.e2e.test.ts` covers critical workflows across routes and reloads, including instance setup and mutations, catalog browsing, and SQL execution.
- `visual/**/*.e2e.test.ts` keeps representative real routes, dialogs, and recovery states in both themes.
- `docs/*.e2e.test.ts` covers built documentation search, runnable examples, and EPUB export.

Playwright forwards Querylane RPCs to an ephemeral loopback HTTP server with scenario fixtures. The browser uses the real Connect client. An unhandled RPC fails the test instead of reaching an external backend. Register a Playwright request or response wait before the action that emits it; prefer visible UI outcomes when the request shape is not the contract. Assertions and timeouts are never retried. CI can rerun a lost worker once at the end for diagnosis. A flaky result still fails the job.

Register RPCs as `Service/Method` (for example, `TableDataService/ReadRows`) or use the fully qualified method from a descriptor. The fixture accepts only Connect v1 JSON POSTs with the registered service, method and media type. An API path prefix such as `/api` is fine. Keep transient server errors in the scenario, not in runner retries.

The shared console fixture does not allow instance writes by default. Register only the mutation your scenario needs. Only explicit Connect errors become RPC responses; a broken handler fails the test. The fixture owns its pooled sockets for one test, blocks new RPCs during teardown, and drains the requests already in progress before closing the server.

Add one journey per distinct browser risk. Use narrower tests for pure models and individual component interactions, and don't replay the same contract across routes merely because they share an implementation.

The [Explorer benchmarks](../docs/performance.md) use separate browser contexts. One times a direct `orders` link through the first visible row. The other starts on a ready database overview and times the click through the route change and visible schema heading, then compresses script and style responses. The report keeps a DOM trace and screencast without capturing an accessibility tree on every action. Other journeys retain full failure tracing.

## Running the suites

From `frontend/`:

```sh
task test:browser:setup
task test:e2e:list
task test:e2e                       # all regular journeys
task test:e2e -- --grep @perf       # only the Explorer benchmark
task test:accessibility
task test:visual:container          # both themes, CI image
```

`task test:e2e:ci` includes accessibility and requires valid samples for both Explorer routes. A missing, malformed, duplicated or over-budget measurement fails the run. Use `--add-reporter`, not `--reporter`, to keep this check. Use `task test:e2e -- <file>` for a focused journey. `task test:docs` expects a repository-root `bun run docs:build` or a `DOCS_BASE_URL` pointing to one.

The pinned Linux Playwright image is authoritative. Update approved screenshots only with `task test:visual:update`. Outside Linux, `task test:visual` uses a looser comparison and refuses baseline updates. Local projects share one `ui-preview` process per run. For parallel workspaces, set a free `PLAYWRIGHT_PORT` instead of reusing a preview. Set `PLAYWRIGHT_BASE_URL` to target an explicit external server.

Record a Chromium journey with `QUERYLANE_E2E_RECORD_MP4=1 task test:e2e -- routing.e2e.test.ts`. Each result includes a video attachment. Recording is off by default; run performance checks without it.

The container mounts the Bun cache on the same private volume as `node_modules` so packages can be hard-linked. It isolates `dist` and discards both volumes on exit. Use `bash quality/testing/playwright-container.sh --dry-run bun run playwright --version` to inspect its arguments.

To reproduce the complete journey job with Linux fonts and screenshots:

```sh
bash quality/testing/playwright-container.sh env -u NO_COLOR NODE_OPTIONS=--disable-warning=DEP0205 QUERYLANE_REQUIRE_EXPLORER_BUDGET=1 bun run playwright test --config=e2e/playwright.config.ts --project=chromium --workers=2
```
