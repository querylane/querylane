# Querylane Playwright smoke tests

Playwright is a frontend UI-state harness for Querylane. It is not the backend end-to-end test layer.

## Contract

- CI starts the frontend only.
- Querylane RPC traffic must be intercepted with `page.route()`.
- Tests use `route.fulfill()` to model happy paths and unhappy paths.
- A spec should not depend on a live backend, meta database, or user PostgreSQL instance.
- Unhandled Querylane RPCs return a mocked 503 error and abort the test so missing scenarios are visible and deterministic.
- Local retries stay off. In CI, only an unexpected worker exit gets one diagnostic rerun, queued behind tests that have not started. Even a recovered crash fails CI. Assertions, timeouts, unmocked RPCs and screenshot mismatches never retry.

## When to add a Playwright test

Use Playwright for smoke coverage of browser-visible behavior:

- route boots into the expected page state
- happy-path form or navigation flow
- important empty/loading/error state
- accessibility smoke (`@a11y`) when useful

Use backend tests for API correctness, database behavior, migrations, and AIP semantics.

## Test design principles

- Treat each spec as a user-facing contract: test visible behavior plus the mocked RPC shape that matters for safety.
- Keep each test under ~1s locally where possible; investigate any e2e test that repeatedly exceeds 2s.
- Prefer 1 mocked browser journey per business risk. Do not add duplicate route-load tests for the same state.
- Use `page.route()` and `route.fulfill()` for every backend condition. Never start a backend just to force an error state.
- Prefer `getByRole()` / `getByLabel()` selectors. `getByText()` is fine for user-visible copy; test ids are only for layout/regression hooks.
- Avoid fixed sleeps and polling loops. Wait on visible UI, URLs, or captured requests.
- Put bulky wire fixtures and reusable route setup in helper modules next to the specs. Specs should read like scenarios.
- Add short comments when a test protects a non-obvious release risk so future agents know why it exists.

## Commands

```bash
bun run test:browser:setup
bun run test:e2e:list
bun run test:e2e
bun run test:e2e:repeat
bun run test:accessibility
bun run test:e2e:ui
bun run test:e2e:debug
bun run test:visual
bun run memory:controls
```

For bounded, report-only SPA retained-resource diagnostics (`memory:controls`, `memory:manifest`, `memory:lifecycle`), see [retained-resource diagnostics](../../docs/frontend/retained-resource-diagnostics.md).

## Conventions

- Put behavior specs in `e2e/tests/*.spec.ts` and visual specs in `e2e/visual/*.spec.ts`.
- Put reusable RPC scenarios in `e2e/tests/querylane-scenarios.ts`.
- Prefer `getByRole`, then `getByLabel`, then visible text.
- Keep scenario responses explicit so tests document frontend expectations.
- Add unhappy paths by fulfilling RPC errors, not by starting a broken backend.

## Visual regression

Pixel comparisons live in `e2e/visual/*.spec.ts` and run in the `visual-light` and `visual-dark` projects. Rstest browser mode has no screenshot assertions, so pixels live here.

- Prefer the real route with mocked RPCs (`page.goto()` plus `page.route()`). This is what users see.
- For isolated states no route can reach, add a scenario component under `src/visual-harness/` and register it in `scenarios.tsx`. Specs open `/visual.html?scenario=<name>`. The entry only exists when `QUERYLANE_VISUAL_HARNESS=1`, which the Playwright web server sets. Production builds never include it.
- Render the same scenario component from the matching `*.browser.test.tsx` so behavior checks and pixels cover identical markup.
- Screenshot the smallest stable region (the page `main`, a dialog, or a section), not the whole viewport.
- Baselines are Linux-only and are captured in the official Playwright image that CI also uses. `updateSnapshots` is `none`, so a missing baseline fails instead of writing a local one.

```bash
bun run test:visual                 # compare against baselines (macOS uses a looser threshold)
bun run test:visual:update          # rewrite baselines in the Playwright container (needs Docker)
bun run test:visual:update e2e/visual/console-roles.spec.ts   # one spec
```

## Playwright 1.66 diagnostics

- Chromium and both visual projects depend on one `ui-preview` project. It owns the local server and never reuses a busy port. Set `PLAYWRIGHT_PORT` for another worktree or `PLAYWRIGHT_BASE_URL` to skip startup and target an existing preview.
- Use `test.use({ locateOnlyVisible: true })` only in specs such as home and routing that select visible copies of responsive content. Keep it off for tests that inspect hidden DOM or preload links.
- To record a single Chromium journey, run `QUERYLANE_E2E_RECORD_MP4=1 bun run test:e2e home.spec.ts -g "ready catalog redirects"`. Open the AV1 MP4 in `test-results/e2e/<test>/attachments/`. Recording is off by default. Keep sensitive content out of recordings.
- For a screenshot mismatch, select **Blink** in the HTML report or Trace Viewer to alternate expected and actual pixels. Open the downloaded CI report with `bunx playwright show-report playwright-report`, or use `bunx playwright show-trace <path-to-trace.zip>`.

## Runner defaults

- A plain `playwright test --config=e2e/playwright.config.ts` runs functional
  Chromium tests. Visual projects use `default: false`; `bun run test:visual`
  still selects both explicitly, including in CI.
- Failed tests retain DOM, accessibility, and screen snapshots in their trace.
  Open the trace viewer's Display Aria mode to inspect accessible names beside
  the action screenshot. Successful tests discard traces.
- Reduced motion uses the standalone test option, so individual suites can
  override it with `test.use({ reducedMotion: "no-preference" })`.
- `bun run test:e2e:profile` adds the Perfetto worker timeline without replacing
  the configured reporters. Open `test-results/perfetto.json` in Perfetto to investigate slow or
  uneven workers; it does not enable retries.
- CI uses the failures and GitHub reporters, a failure-only HTML report, and a full JSON report.
- Browser setup uses `--no-remove` to preserve browsers needed by other workspaces.

### Choosing the other new APIs

Use features for real scenarios, not to expand smoke tests artificially:

- `test.step(..., { params })`: instance-creation setup records the route and
  empty-catalog scenario. Never put credentials in reporter parameters.
- `locator.visible()`: prefer it over `:visible` when hidden duplicate elements
  really need filtering. Existing role locators already exclude hidden elements.
- Named test locks: only for unavoidable shared external resources. These tests
  use isolated browser contexts and mocked RPCs, so no locks are needed.
- Selector-free `frameLocator()`: only for cross-frame content; this app's smoke
  flows do not use iframes.
- `ariaSnapshotJSON()`: for consumers needing structured accessibility data;
  failure traces already provide accessibility snapshots without extra attachments.
- Typed request `json()`: for APIRequestContext consumers. Our frontend harness
  fulfills mocked RPCs instead of issuing live API requests.
- Standalone `forcedColors` and `contrast`: available for targeted accessibility
  scenarios, not new blanket projects that multiply every smoke test.
- Credential arrays and authenticated codegen: no HTTP Basic auth in this harness.
- OPFS storage state: no persisted origin-private files to restore.
- `dialogclosed`: no native JavaScript dialog lifecycle in these smoke flows.
- Stories registry typing: no experimental Playwright component-testing packages;
  component tests remain on Rstest.

CI uses `ubuntu-latest`, not the removed Ubuntu 20.04 platform. Browser installation
follows the pinned package's browser manifest; no manual browser version pins.
