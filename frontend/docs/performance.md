# Frontend performance measurement

Querylane stays client-side only. Measure performance in 4 layers instead of trusting 1 score.

## Local commands

```bash
cd frontend
bun run build                    # native React + hard gzip bundle budgets
bun run build:redact             # opt-in TanStack Redact, same budgets
bun run dev:scan                 # local React Scan + default global Compiler
bun run perf:lighthouse          # build, run Lighthouse CI, print summary
bun run perf:lighthouse:public   # one run, upload public Google report links
bun run test:e2e -- --grep @perf # mocked task-level Data Explorer budgets
bun run build:profile            # Rsdoctor route chunk analysis
bun run doctor                   # React Doctor full health gate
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

Lighthouse writes HTML and JSON reports to `frontend/test-results/lighthouse`,
outside the production build. `bun run lighthouse:summary` reads only the latest
run's manifest. Missing or malformed reports fail the command.
Public report links use Lighthouse CI temporary public storage. Those links are
shareable and intended for CI logs or pull request comments. They are not the
long-term source of truth; keep bundle budgets and local assertions as the hard
gate.

## Rsdoctor analysis loop

Querylane uses Rsbuild 2 with Rsdoctor 2 opt-in through `build:profile`. Normal
builds do not collect profiles. The pinned `@rsdoctor/agent-cli` (`bun run analyze`)
reads local `node_modules/.cache/rsdoctor/rsdoctor-data.json` reports without an
MCP server or external upload.

From `frontend/`:

```bash
bun run analyze --describe       # pinned Rsdoctor Agent CLI commands

# Baseline before changing imports or chunking. Cleans dist, not the build cache.
bun run build:profile
# Copy the baseline before the next profiled build overwrites the cache report.
cp node_modules/.cache/rsdoctor/rsdoctor-data.json /tmp/querylane-rsdoctor-baseline.json

bun run analyze bundle optimize --data-file node_modules/.cache/rsdoctor/rsdoctor-data.json
bun run analyze tree-shaking summary --data-file node_modules/.cache/rsdoctor/rsdoctor-data.json
bun run analyze tree-shaking retained-modules --emitted-only --sort parsedSize --limit 25 --data-file node_modules/.cache/rsdoctor/rsdoctor-data.json
bun run analyze loaders hot-files --data-file node_modules/.cache/rsdoctor/rsdoctor-data.json

# After one evidence-backed change, rebuild and compare.
bun run build:profile
bun run analyze assets diff --baseline /tmp/querylane-rsdoctor-baseline.json --current node_modules/.cache/rsdoctor/rsdoctor-data.json --data-file node_modules/.cache/rsdoctor/rsdoctor-data.json
```

`build:profile` enforces both Rsdoctor's custom graph contracts (via native Rsdoctor 2
compilation errors) and `scripts/check-bundle-budget.ts`. Because Rsdoctor writes its
reports to `node_modules/.cache/rsdoctor`, `dist/` stays clean and `check-bundle-budget.ts`
counts every emitted application HTML, JS, and CSS asset. Reports contain source and
resolved build configuration: keep them local.

## Opt-in TanStack Redact

Native React remains the default. `QUERYLANE_RENDERER=redact` selects the pinned
`@tanstack/redact@0.3.1` runtime at build/test time, not through a public runtime
flag. `bun run build:redact` is the production shortcut. Unset `QUERYLANE_RENDERER`
or set it to `react` to return to native React. Invalid values fail immediately.

The renderer resolver (`rsbuild.aliases.ts`) supplies exact
React, DOM, server, JSX, Compiler, scheduler, and `use-sync-external-store` aliases
to both Rsbuild and Rstest. Keep Redact's full feature registration intact; no nano
preset or feature stubs. React Compiler stays in `infer` mode targeting React 19.
Native React profiling (`QUERYLANE_REACT_PROFILE=1`) and Redact are mutually
exclusive. Use native React for profiler traces, Rsdoctor for bundle comparisons.
Runtime mode, compatibility version, lockfile, and `patchedDependencies` participate
in build-cache invalidation. Rsdoctor's `rendererMatchesBuild` emitted-chunk rule
rejects a missing selected renderer or any retained mixture of native
`react`/`react-dom`/`scheduler` and `@tanstack/redact`.

### Paired production measurements (base `92e33449`)

Measured on macOS arm64, Node 26.13.0, Bun 1.4.4, same source and locked packages,
comparing `bun run build` (native React) against `QUERYLANE_RENDERER=redact RSDOCTOR=1 bun run build`
(patched `@tanstack/redact@0.3.1`) via `collectBundleBudgetStats`.
Deltas use unrounded byte counts. These measure payload size, not rendering speed.

| Metric | Native React (default) | Patched Redact (opt-in) | Redact vs Native |
| --- | ---: | ---: | ---: |
| Initial scripts/styles, gzip | `357.1 KiB` | `316.8 KiB` | `-40.4 KiB` (`-11.3%`) |
| Initial scripts/styles, Brotli | `299.1 KiB` | `265.0 KiB` | `-34.1 KiB` |
| Initial scripts/styles, raw | `1260.9 KiB` | `1117.1 KiB` | `-143.9 KiB` |
| Initial requests | `5` | `4` | `-1` |
| Initial JavaScript, gzip | `322.7 KiB` | `282.4 KiB` | `-40.4 KiB` |
| Core application total, gzip | `1063.8 KiB` | `1021.4 KiB` | `-42.5 KiB` |
| Core application total, Brotli | `898.0 KiB` | `862.4 KiB` | `-35.6 KiB` |
| Total, gzip | `1443.9 KiB` | `1398.7 KiB` | `-45.3 KiB` |
| Total, Brotli | `1224.5 KiB` | `1186.5 KiB` | `-38.0 KiB` |

### Compatibility patch and verification

The checked-in Bun patch (`frontend/patches/@tanstack%2Fredact@0.3.1.patch`) keeps
the package license intact and fixes observed React-compatibility gaps in `0.3.1`
rather than changing application behavior to fit the runtime:

- **SVG presentation attributes**: map React 19's hyphenated SVG presentation
  attribute set (including `stopColor`, `stopOpacity`, `vectorEffect`, `paintOrder`,
  `markerEnd`, `shapeRendering`, `textAnchor`, `transformOrigin`) to kebab-case
  while preserving camelCase SVG geometry attributes (`viewBox`, `preserveAspectRatio`,
  `gradientUnits`, `clipPathUnits`).
- **SVG `foreignObject` namespace**: create HTML children of `foreignObject` in the
  XHTML namespace so embedded schema-diagram controls remain native HTML buttons.
- **Checkbox/radio change & focus/blur event normalization**: dispatch each
  control change once along the logical tree, including across portals. Text edits
  reach the form before blur. Checkbox changes follow the click and preserve its
  modifiers for grid selection. Restore the committed value for controlled checkboxes
  even if the owner cancels without rerendering. Native `change` avoids duplicate
  radio events on re-click. Normalize synthetic `event.type` for
  `change`/`focus`/`blur`, and copy standard `Event.prototype` fields (`type`,
  `target`, `currentTarget`, `bubbles`, `cancelable`, `composed`, `eventPhase`,
  `isTrusted`, `timeStamp`) even on non-enumerable ES6 `Event` subclasses.
- **Unkeyed single Fragment identity**: unwrap a single unkeyed, ref-less Fragment
  during reconciliation while still resetting identity for keyed or nested Fragments.
- **React portal event propagation**: bridge capture and bubble events across
  `createPortal` boundaries in logical React fiber tree order (stopping each portal
  container's bridged segment at the nearest physical ancestor so nested DOM + portal
  ancestors preserve exact React ordering, isolating unrelated physical DOM ancestors
  via `isFiberDescendant`, and cleaning up portal container listeners on unmount/rollback).
  Required by Base UI 1.9's `useDismiss` (`insideReactTree`) when a nested portal
  such as `Select.Popup` opens inside a `Popover`.

Regression tests in `src/__tests__/renderer-compat.browser.test.tsx` verify these
contracts on both runtimes, and `scripts/rsdoctor-bundle-contracts.unit.test.ts`
exercises `rendererMatchesBuild` positive and negative controls through real
Rsdoctor 2 builds. CI runs browser (light + dark), E2E (including WebMCP and filter
token inputs), production build + Rsdoctor contracts, and all three visual shards
for **both** renderers.

Known limits: Redact remains experimental, synchronous, and build-time opt-in.
Chromium CSR verification does not prove full React SSR/hydration, other-browser,
or assistive-technology parity. In dev/test-only `happy-dom` integration tests,
Redact's `act()` defers update draining until an async `act()` callback resolves
(impacting `base-ui-adapter.integration.test.tsx` when run under `QUERYLANE_RENDERER=redact`,
while the real Chromium WebMCP E2E tests in `agent-drafts.spec.ts` pass); unit and
integration CI jobs remain on native React.

## Accessibility manual-check evidence

Lighthouse always lists some accessibility checks as manual because it cannot
prove intent, visual order, or focus behavior from static audits alone. Querylane
keeps those checks covered by Playwright accessibility tests.

The Data Explorer accessibility test uses Lighthouse's configured URL and mock
responses. It must render an order before scanning, so an access-denied page
cannot stand in for the grid. The fixture only grants instance, catalog and
row reads.

Run:

```bash
cd frontend
bun run test:accessibility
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
| Offscreen content is hidden from assistive technology | Axe checks run against the exact mocked route; manual review remains required for new responsive drawers/popovers. |
| Custom controls have associated labels | Role/name assertions cover custom select, tab, and toolbar controls. |
| Custom controls have ARIA roles | Role assertions cover tabs, tablists, comboboxes, buttons, and complementary navigation. |

## Current local policy

- Hard gates: deterministic bundle budgets from `scripts/check-bundle-budget.ts`.
- Hard gates: Lighthouse desktop category scores must stay 100/100 from local `bun run perf:lighthouse`.
- User journey gates: Playwright `@perf` specs for mocked Data Explorer readiness and payload budgets.
- React health gates: React Doctor full scans locally and in `frontend-ci`.

The Lighthouse command uses 3 desktop runs and median assertions against a mocked Data Explorer route. The mock API is served only by `scripts/lighthouse-mock-server.ts`; production transport has no public performance-demo flag or fixture branch. Lighthouse uses actual local Chrome timings, not simulated throttling, then writes HTML and JSON reports with performance, accessibility, best practices, SEO, first contentful paint, largest contentful paint, speed index, total blocking time, time to interactive, and cumulative layout shift.

Like the [bundled Go server](../../backend/middleware/spa.go), the mock serves gzip
when the browser accepts it, not Brotli. This changes transfer sizes compared
with older Lighthouse reports. The build still measures both formats and reuses
asset sizes for initial requests without changing the budgets.

## Current thresholds

Limits are inclusive. Check the source for the exact thresholds and the
reason behind each change:

| Gate | What it measures |
| --- | --- |
| [Bundle budgets](../scripts/check-bundle-budget.ts) | Initial requests, initial JavaScript, core assets, largest async script and deferred features, in gzip bytes |
| [Lighthouse](../lighthouserc.cjs) | Category score floors and ceilings for paint, speed index, blocking time, time to interactive and layout shift |
| [Data Explorer](../scripts/perf-budgets.ts) | Direct load and overview click to ready, plus the cold navigation payload in gzip bytes |

## Next high-confidence upgrades

1. Move bundle comparison into pull requests once the main artifact source is stable.
2. Add Playwright collection for Long Animation Frames and long tasks around Data Explorer interactions.
3. Add local Web Vitals lab collection once the report shape is useful and stable.
4. Add CI only after the local report shape is useful and stable.
5. Add a mocked query editor perf journey once the route has stable fixtures and a clear ready marker.
