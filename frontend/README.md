# Frontend

React + TypeScript app bundled with Rsbuild.

## Runtime policy

- Install the repository’s pinned Node and Bun versions and [Go Task](https://taskfile.dev/docs/installation) (CI: 3.54.0). From `frontend/` run `bun install --frozen-lockfile`.
- Standard commands use Bun. [Taskfile.yaml](Taskfile.yaml) owns multi-step workflows and invokes project-local tools. From the repository root use `task frontend:quality:gate` or `task frontend:test:browser`.
- Rstest runs unit and DOM integration tests with Happy DOM. Transport, setup-store, and server-rendering integration tests run directly in Node. Browser behavior tests use real Chromium. Playwright owns E2E and visual regression (`e2e/visual`). See [browser and visual regression](docs/testing/browser-visual-regression.md) and [Landmines test policy](docs/testing/landmines.md).
- `react-doctor` runs lint/dead-code checks.

Rstest reuses four VM threads for unit and integration tests while giving
each file its own VM context and each DOM suite a Happy DOM window. It
[prebundles the pinned environment](https://rstest.rs/config/test/test-environment#environment-prebundle)
and caches test builds. Browser-specific contracts for click events, live
attribute handles, and blob URLs run in Chromium.

## Optional: global store for local worktrees

`bun install --frozen-lockfile` remains the default, including in CI. In a fresh
local worktree, a warm [Bun global store](https://bun.sh/docs/pm/global-store) can
speed up the frontend install. From the repository root:

```sh
cd frontend
BUN_INSTALL_GLOBAL_STORE=1 bun install --frozen-lockfile --linker isolated
```

Use the opt-in command for each install that should use the store. To switch
layouts, remove only that worktree's `frontend/node_modules` before reinstalling.
If you clear Bun's shared cache, reinstall to restore the links.

## Commands

From `frontend/`:

| Command | Purpose |
| --- | --- |
| `bun run dev` / `task dev:scan` | Start local development, optionally with React Scan. |
| `bun run format` / `bun run lint` | Apply safe fixes or check the full policy, Biome and typed Oxlint. |
| `bun run typecheck` | Check all compiler projects with tsrs and the TypeScript nightly. |
| `bun run build` / `bun run preview` | Build with bundle budgets, then serve that build locally. |
| `task quality:gate` | Lint, full React Doctor, both compilers, UI SDK contracts, build, unit and integration tests. |
| `task doctor` | Run the same full React Doctor scan as CI. Warnings and incomplete local scans fail. |
| `task quality:changed` | Full lint and types; changed Doctor and Rstest suites against `QUALITY_BASE_REF` (default `origin/main`). |
| `task test:unit` / `task test:integration` | Run one Rstest suite. Append `:watch` to watch. |
| `task test:browser` | Run Rstest in Chromium, light and dark. |
| `task test:e2e` / `task test:accessibility` | Run browser journeys or accessibility checks. |
| `task test:visual:container` | Compare both themes with the checked-in Linux baselines. |
| `task perf:lighthouse` | Build and measure the table route locally. |

Use `task --list-all` for the full list. Pass runner flags after `--`, for example `task test:e2e -- --grep @perf`.

## Finding code

- `src/routes/` wires navigation. Feature folders own behavior, with direct imports rather than re-export barrels. Explorer loads the schema map, view panels and table grid only when needed.
- `src/components/ui/` owns Base UI controls. The matching families in `src/components/ui/querylane/` add SDK behavior. Keep permission decisions in the feature or its API hooks, not the visual adapter.
- [quality/](quality/README.md) owns lint, CI, bundle contracts and test discovery. Source tests live beside their subjects; [e2e/](e2e/README.md) owns cross-route journeys.

## Agent-friendly test output

- Rstest automatically selects its compact Markdown reporter for coding agents.
- Rstest browser mode does not support screenshot assertions, so visual regression moves to Playwright `toHaveScreenshot` (see `e2e/README.md`).
- The Playwright reporter checks Explorer measurements and prints a compact summary. CI adds GitHub annotations, JSON, and failure artifacts.

### Agent boundaries

This README is agent-facing documentation under `frontend/**/*{.md,_agent.{js,ts,json},agent.{config,schema}.{js,ts,json}}`.

- Allowed: inspect files, run `bun run lint`, `bun run typecheck`, `task test:*`, compare screenshots, and propose patches.
- Forbidden without human approval: read secrets, call production services, deploy, mutate schemas, or push/commit changes outside an explicit user request.
- Required checkpoint: get or rely on explicit human instruction before pushing code, refreshing baselines, or changing CI behavior.
- Escalate when a test requires credentials, network access beyond package/GitHub tooling, or a snapshot change whose UX intent is unclear.

## Lint and format consistency

Biome owns formatting. Keep the editor on the repository binary and leave Prettier disabled. Typed Oxlint, the [reviewed quality policy](quality/README.md), and full React Doctor complement Biome. Use the Conventional Commits format in [AGENTS.md](AGENTS.md).

## Stack

- Rsbuild + Rspack
- React 19
- TanStack Router file-based routing
- Tailwind CSS 4
- Rstest (unit/integration/browser behavior) + Playwright (e2e and visual regression)

## Diagnostics

- Runtime diagnostics stay in local app error states and tests.
- Production builds do not upload source maps or initialize external product analytics/error tracking clients.

### Bundle contracts

Run `task build:profile` to check the production module graph. CI enables the same checks with `RSDOCTOR=1`. Reports stay in `node_modules/.cache/rsdoctor`, outside deployment output.

- Heavy feature dependencies stay outside all initial chunks, including shared vendors.
- Landing, new-instance, instance-overview, and database-explorer component splits must
  exist in async chunks. Their route configuration may remain eager.
- Shiki's Oniguruma engine and WASM entrypoints are forbidden in every emitted chunk.
  Its JavaScript engine, `oniguruma-to-es`, and `oniguruma-parser` remain allowed when deferred.

Rules live in `quality/bundles/rsdoctor-bundle-contracts.ts`, using Rsdoctor's
[custom rule API](https://rsdoctor.rs/guide/rules/rule-custom). They follow concatenated
modules and ignore tree-shaken modules; `cross-chunks-package` stays off because of
known route/CSS false positives. An `onCheckEnd` hook fails only these contracts because
Rsdoctor can surface rule findings as compiler warnings.
Update the explicit route sentinels when intentionally
renaming those routes. Ordinary local `bun run build` keeps its existing byte-budget gate;
use `task build:profile` for graph enforcement.
