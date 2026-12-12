# Querylane Playwright tests

Playwright runs the built frontend in Chromium. Backend integration tests own PostgreSQL behavior and API correctness; Playwright owns workflows where browser state, navigation, or the Connect wire contract matters.

- `journeys/*.e2e.test.ts` covers critical workflows across routes and reloads, including instance setup and mutations, catalog browsing, and SQL execution.
- `visual/*.e2e.test.ts` keeps representative real routes, dialogs, and recovery states in both themes.
- `docs/*.e2e.test.ts` covers built documentation search, runnable examples, and EPUB export.

Playwright forwards Querylane RPCs to an ephemeral loopback HTTP server with scenario fixtures. The browser uses the real Connect client. An unhandled RPC fails the test instead of reaching an external backend. Register a Playwright request or response wait before the action that emits it; prefer visible UI outcomes when the request shape is not the contract. Keep retries disabled.

Register RPCs as `Service/Method` (for example, `TableDataService/ReadRows`) or use the fully qualified method from a descriptor. The fixture accepts only Connect v1 JSON POSTs with the registered service, method and media type. An API path prefix such as `/api` is fine. Keep transient server errors in the scenario, not in runner retries.

The shared console fixture does not allow instance writes by default. Register only the mutation your scenario needs. Only explicit Connect errors become RPC responses; a broken handler fails the test. The fixture owns its pooled sockets for one test, blocks new RPCs during teardown, and drains the requests already in progress before closing the server.

Add one journey per distinct browser risk. Use narrower tests for pure models and individual component interactions, and don't replay the same contract across routes merely because they share an implementation.

The Data Explorer performance journey waits for the overview catalog to render, then times the click through both the route change and the visible schema heading. It retains the DOM trace, screencast, and failure screenshot but avoids synchronous ARIA and screen captures at every action. Compression happens after the timer stops. The report attaches the measured milliseconds and gzip bytes. The other journeys keep full tracing.

## Running the suites

```sh
bun run test:browser:setup
bun run test:e2e:list
bun run test:e2e
bun run test:accessibility
bun run test:visual
bun run test:visual:container
```

`test:e2e:ci` includes accessibility-tagged tests. `test:docs` expects the repository's documentation build or a `DOCS_BASE_URL` pointing to one.

Linux screenshot baselines are generated only in the pinned Playwright image via `bun run test:visual:update`. Other platforms can compare with a looser threshold, but their results are not authoritative. Use `PLAYWRIGHT_PORT` for simultaneous workspaces instead of reusing a preview.

The Linux container puts the Bun cache on the same private volume as `node_modules` so packages can be hard-linked rather than copied across filesystems. Docker discards that volume on exit.

To inspect the exact Docker invocation without launching it, run `bash scripts/playwright-container.sh --dry-run bun run test:visual`. Playwright options such as `--grep "table | workbench"` pass through as arguments, not shell code.
