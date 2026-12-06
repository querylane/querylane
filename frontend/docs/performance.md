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
bun run build:profile            # Rsdoctor 2 graph contracts + byte budgets
bun run analyze --describe       # pinned Rsdoctor Agent CLI commands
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

Lighthouse HTML and JSON reports are written to `frontend/dist/lighthouse`.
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

The shared build-mode resolver (`scripts/react-performance-mode.ts`) supplies exact
React, DOM, server, JSX, Compiler, scheduler, and `use-sync-external-store` aliases
to both Rsbuild and Rstest. Keep Redact's full feature registration intact; no nano
preset or feature stubs. React Compiler stays in `infer` mode targeting React 19.
Runtime mode, compatibility version, lockfile, and `patchedDependencies` participate
in build-cache invalidation. Rsdoctor's `rendererMatchesBuild` emitted-chunk rule
rejects a missing selected renderer or any retained mixture of native
`react`/`react-dom`/`scheduler` and `@tanstack/redact`.

### Paired normal production measurements (rebased on `origin/main` `dab711f8`)

Measured on macOS arm64, Node 26.13.0, Bun 1.4.5, same source and locked packages,
comparing `bun run build` (native React) against `QUERYLANE_RENDERER=redact RSDOCTOR=1 bun run build`
(patched `@tanstack/redact@0.3.1`) via `collectBundleBudgetStats`:

| Metric | Native React (default) | Patched Redact (opt-in) | Redact vs Native |
| --- | ---: | ---: | ---: |
| Initial scripts/styles, gzip | `358.9 KiB` | `318.5 KiB` | `−40.4 KiB` (`−11.3%`) |
| Initial scripts/styles, brotli | `300.1 KiB` | `265.9 KiB` | `−34.2 KiB` |
| Initial JavaScript, gzip | `324.5 KiB` | `284.1 KiB` | `−40.4 KiB` |
| Core application total, gzip | `1069.8 KiB` | `1026.9 KiB` | `−42.9 KiB` |
| All application HTML/JS/CSS, gzip | `1450.7 KiB` | `1404.9 KiB` | `−45.8 KiB` |
| All application HTML/JS/CSS, brotli | `1228.3 KiB` | `1189.1 KiB` | `−39.2 KiB` |
| Initial script/style requests | `5` | `4` | `−1` |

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
- **Checkbox/radio change & focus/blur event normalization**: dispatch checkbox
  `onChange` on `click` (preserving modifier keys such as Shift-selection in the grid)
  while keeping radio `onChange` on native `change` (so re-clicking an already-checked
  radio does not re-fire `onChange`), normalize synthetic `event.type` for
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
- React health gates: React Doctor changed-file checks in `frontend-ci`.

The Lighthouse command uses 3 desktop runs and median assertions against a mocked Data Explorer route. The mock API is served only by `scripts/lighthouse-mock-server.ts`; production transport has no public performance-demo flag or fixture branch. Lighthouse uses actual local Chrome timings, not simulated throttling, then writes HTML and JSON reports with performance, accessibility, best practices, SEO, first contentful paint, largest contentful paint, speed index, total blocking time, time to interactive, and cumulative layout shift.

## Current thresholds

| Metric | Initial policy |
| --- | --- |
| Initial gzip | Hard fail at 450 KiB |
| Initial JavaScript gzip | Hard fail at 400 KiB |
| Core gzip | Hard fail at 950 KiB |
| Largest async JavaScript gzip | Hard fail at 130 KiB |
| Deferred visualization gzip | Hard fail at 90 KiB |
| Lighthouse performance | Hard fail below 100 |
| Lighthouse accessibility | Hard fail below 100 |
| Lighthouse best practices | Hard fail below 100 |
| Lighthouse SEO | Hard fail below 100 |
| First contentful paint | Hard fail above 0.5 s |
| Largest contentful paint | Hard fail above 1.2 s |
| Speed index | Hard fail above 0.7 s |
| Total blocking time | Hard fail above 50 ms |
| Time to interactive | Hard fail above 1.0 s |
| Cumulative layout shift | Hard fail above 0.01 |
| Data Explorer direct ready | Hard fail at 1200 ms in Playwright perf spec |
| Data Explorer overview click | Hard fail at 1000 ms in Playwright perf spec |
| Data Explorer cold payload | Hard fail at 160 KiB gzip in Playwright perf spec |

## Next high-confidence upgrades

1. Move bundle comparison into pull requests once the main artifact source is stable.
2. Add Playwright collection for Long Animation Frames and long tasks around Data Explorer interactions.
3. Add local Web Vitals lab collection once the report shape is useful and stable.
4. Add CI only after the local report shape is useful and stable.
5. Add a mocked query editor perf journey once the route has stable fixtures and a clear ready marker.
