# Frontend performance measurement

Track what a database operator waits for. Build size, navigation, browser audits and static React checks measure different things.

## Local commands

```bash
cd frontend
bun run build                      # gzip and module contracts
task build:profile                 # include Rsdoctor graph checks
task test:e2e:ci -- --grep @perf   # require the Explorer measurement
task perf:lighthouse               # build, run 3 times, print local results
task doctor                        # full React health gate
task dev:scan                      # opt-in local React Scan
```

React Scan is local-only and opt-in. `dev:scan` serves the exact pinned package
asset before React; normal development and production builds omit it. A build
with `QUERYLANE_REACT_SCAN=1` is rejected. React Compiler runs globally in
`infer` mode by default. For single local comparisons, set
`QUERYLANE_REACT_COMPILER_MODE=annotation` on `dev` or `build` directly.
Verify compilation through the production build output and React DevTools.

See the [2026-07-16 React performance audit](react-performance-audit-2026-07-16.md)
for the 5-run baseline, compatibility findings, and raw measurements.

Rsdoctor reports are written to `frontend/node_modules/.cache/rsdoctor`, outside the deployment output.

Lighthouse writes HTML and JSON to `frontend/node_modules/.cache/lighthouse`. The summary reads the latest run’s manifest, not earlier measurements in the cache. Missing or malformed reports fail the command. Raw reports stay out of the formatter and the deployable `dist/`.
Only `task perf:lighthouse:public` uploads to Lighthouse CI temporary public storage. Those links are
shareable and intended for CI logs or pull request comments. They are not the
long-term source of truth; keep bundle budgets and local assertions as the hard
gate.

## Accessibility manual-check evidence

Lighthouse always lists some accessibility checks as manual because it cannot
prove intent, visual order, or focus behavior from static audits alone. Querylane
keeps those checks covered by Playwright accessibility tests.

[The Explorer check](../e2e/journeys/lighthouse.e2e.test.ts) opens the configured
Lighthouse URL with the same RPC responses and grants. An order must render
before the accessibility scan, so a loading or access screen cannot pass instead.

Run:

```bash
cd frontend
task test:accessibility
```

Current route-level coverage:

| Lighthouse manual item | Querylane evidence |
| --- | --- |
| Interactive controls are keyboard focusable | `data explorer: Lighthouse route covers manual accessibility contracts` focuses key Data Explorer controls and walks tab focus. |
| Interactive elements indicate their purpose and state | Axe plus role/name assertions cover buttons, comboboxes, selected tabs, and labels. |
| The page has a logical tab order | The Data Explorer test starts in the object browser and proves tab focus can move through and out of that region. |
| Visual order on the page follows DOM order | Manual visual review remains required for major layout changes; current route uses source order of app nav, object browser, then detail region. |
| User focus is not accidentally trapped in a region | The Data Explorer test verifies focus leaves the object browser. |
| The user's focus is directed to new content added to the page | Route and tab content changes are checked by visible headings, selected tab state, and focused controls. |
| HTML5 landmark elements are used to improve navigation | The Data Explorer route has a single `main`, plus named complementary and detail regions. |
| Offscreen content is hidden from assistive technology | Axe checks run against the same route with loopback data; manual review remains required for new responsive drawers/popovers. |
| Custom controls have associated labels | Role/name assertions cover custom select, tab, and toolbar controls. |
| Custom controls have ARIA roles | Role assertions cover tabs, tablists, comboboxes, buttons, and complementary navigation. |

## Explorer readiness

[Two browser journeys](../e2e/journeys/data-explorer-perf.e2e.test.ts) start in separate cold browser contexts. The direct link must show the `public.orders` heading and first row within 1,200 ms, including the table detail download and `ReadRows` request.

The Overview journey waits for the database overview and its catalog to be visible. It drains pending assets, starts the clock, clicks **Data explorer** and waits for both the route and the schema heading. It stops the timer before compressing the new script and style bodies. This measures what the test observes, not a field percentile or raw transfer bytes.

[The reporter](../quality/performance/explorer-budget.ts) checks every sample after the run. CI requires both routes: missing, ambiguous or invalid data fails the job. Each performance test keeps a trace even if only the budget fails. To investigate a regression, compare the two builds with the same harness, Chromium version, loopback fixture and fresh browser contexts. Check initial bytes too: moving a download earlier is not a saving.

The Objects tab needs neither the graph layout nor a grid. Schema map, standard view content and materialized view detail load on demand. A view plan check still requires a click.

On a cold link, the setup check starts alongside route loading. Table links load the shell and the selected panel in parallel. Data and metadata share the shell, but opening Constraints doesn't require the grid renderer. Focusing or hovering a tab can warm its code, never its data. Only the authorized Data tab requests rows, with the saved sort and projection on its first request. Metadata tabs report their own freshness.

Loaded tabs switch in one render. On a cold switch, the previous panel stays visible but inert until the selected panel’s code and data are ready. The loader appears only if that takes more than 200 ms. Switching tables drops the old panel immediately.

## Database and role maps

[Layout](../src/features/database-visualization/flow/layout.ts) records the earliest visible parent while indexing edges. Sorting a rank now looks up parent order instead of filtering the whole edge list per comparison. A [weak cache](../src/features/database-visualization/flow/react-flow-graph.ts) reuses layouts for the same nodes, edges, density and direction. Selection does not trigger a new layout. Dropping the source arrays lets the browser reclaim the layout.

For a local comparison, build the same structure model on each revision. Use a single schema, 10 columns per table and no constraints. Time graph creation with fresh node and edge arrays for each sample, not the React render. Compare node order, positions and edge labels separately. Do not add machine-specific timing assertions to unit tests.

## Enforced limits

[Bundle budgets](../quality/bundles/check-bundle-budget.ts) apply to every production build. CI additionally checks the Rsdoctor module graph and runs full React Doctor. The [performance limits](../quality/performance/perf-budgets.ts) for both Explorer routes apply in Playwright. The standalone CLI’s build-time threshold is diagnostic.

| Metric | Maximum |
| --- | ---: |
| Initial assets / initial JavaScript, gzip | 450 / 400 KiB |
| Core assets / largest async script, gzip | 1,105 / 130 KiB |
| Deferred graph / charts, gzip | 91 / 145 KiB |
| Deferred SQL editor / highlighter, gzip | 206 / 90 KiB |
| Deferred agent tools, gzip | 20 KiB |
| Database overview → Explorer, observed readiness | 1,000 ms |
| Database overview → Explorer, new JavaScript and CSS, gzip | 64 KiB |

## Local Lighthouse

[The desktop config](../lighthouse.config.cjs) uses three local Chromium runs and median assertions. [The loopback server](../quality/performance/lighthouse/server.ts) serves a representative table route. Like the [bundled Go server](../../backend/middleware/spa.go), it serves gzip when accepted, not Brotli. Build budgets still check both formats. There is no demo branch in production transport. All four scored categories must be 100/100. Maximums: FCP 0.5 s, LCP 1.2 s, Speed Index 0.7 s, total blocking time 50 ms, interactive 1.0 s and CLS 0.01. Local results use actual timings, not simulated throttling.
