# Frontend

React + TypeScript app bundled with Rsbuild.

## Runtime policy

- Frontend scripts use the Bun runtime by default.
- Run frontend workflows through `bun run <script>` so local `node_modules/.bin` tools are used consistently.
- Rstest runs unit and integration tests with the turbo-dom emulator (`@miaskiewicz/turbo-dom`). Browser behavior tests use real Chromium. Playwright owns E2E and visual regression (`e2e/visual`). See `docs/testing/browser-visual-regression.md`.
- `react-doctor` runs lint/dead-code checks.

Rstest 1.0.0-beta.1 reuses four VM threads for unit and integration tests.
Each file still gets its own VM context and turbo-dom environment, installed
before the shared test setup. Browser tests still run in Chromium.
The DOM suites keep browser export resolution and dependency bundling, while the
turbo-dom runtime stays external so its native parser and WASM fallback resolve
their package assets. Node's fetch, timers, performance and object URLs remain
intact. See [the pinned compatibility patch](patches/README.md) for the two
upstream DOM fixes required by the accessibility and agent-adapter tests.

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

## Scripts

- `bun run dev` - start dev server
- `bun run dev:scan` - start local dev with React Scan and the default global Compiler
- `bun run build` - build production assets
- `bun run preview` - preview the production build
- `bun run quality:gate` - run the standard full local gate with React Doctor, typecheck, build, unit tests, and integration tests
- `bun run quality:changed` - run changed-file Ultracite, React Doctor, typecheck, and changed Rstest suites against `QUALITY_BASE_REF` (defaults to `origin/main`)
- `bun run type:check` - run the TypeScript project build check used by local hooks and CI
- `bun run doctor` - run React Doctor against the whole frontend
- `bun run doctor:full` - run React Doctor against the whole frontend
- `bun run doctor:audit` - run full React Doctor with inline suppressions ignored
- `bun run test:unit` - run unit tests with Rstest and turbo-dom
- `bun run test:integration` - run integration tests with Rstest and turbo-dom
- `bun run test:unit:watch` - run unit tests in Rstest watch mode
- `bun run test:integration:watch` - run integration tests in Rstest watch mode
- `bun run test:browser` - run Rstest browser behavior tests in Chromium (light and dark)
- `bun run test:e2e` - run Playwright end-to-end tests
- `bun run test:visual` - run Playwright visual regression tests in light and dark
- `bun run test:visual:update` - regenerate Linux visual baselines in the Playwright container
- `bun run test:accessibility` - run dedicated Playwright accessibility checks with axe-core
- `bun run perf:lighthouse` - build and generate local Lighthouse HTML/JSON reports
- `bun run lint` - run canonical Biome checks
- `bun run lint:changed` - run canonical Biome checks only on changed frontend files
- `bun run lint:fix` - apply canonical Biome fixes

## Agent-friendly test output

- Rstest automatically selects its compact Markdown reporter for coding agents.
- Rstest browser mode does not support screenshot assertions, so visual regression moves to Playwright `toHaveScreenshot` (see `e2e/README.md`).
- Playwright local runs use a compact reporter; CI uses the built-in list reporter plus failure artifacts.

### Agent boundaries

This README is agent-facing documentation under `frontend/**/*{.md,_agent.{js,ts,json},agent.{config,schema}.{js,ts,json}}`.

- Allowed: inspect files, run `bun run lint`, `bun run type:check`, `bun run test:*`, compare screenshots, and propose patches.
- Forbidden without human approval: read secrets, call production services, deploy, mutate schemas, or push/commit changes outside an explicit user request.
- Required checkpoint: get or rely on explicit human instruction before pushing code, refreshing baselines, or changing CI behavior.
- Escalate when a test requires credentials, network access beyond package/GitHub tooling, or a snapshot change whose UX intent is unclear.

## Lint and format consistency

- This repository uses Biome as the single source of truth for formatting and linting.
- Workspace settings force Biome in Cursor/VS Code and disable Prettier for this project.
- The editor is pinned to the local `node_modules` Biome binary to avoid version drift.
- Commit hook (`lefthook`) and CI both run Biome, so all contributors get the same output path.
- Commit messages should follow the repository Conventional Commits policy from the root `AGENTS.md`.

## Troubleshooting

- Run most frontend workflows through `bun run <script>` from the `frontend` directory.
- Use `bun run <script>` for `quality:gate`, `test:integration*`, and `test:browser*`.
- Another package manager can bypass Bun runtime enforcement.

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

Run `bun run build:profile` to check the production module/chunk graph. Successful builds
generate `dist/rsdoctor-report.html` and `dist/rsdoctor-data.json`. Frontend CI runs this after
the normal build and byte budgets; contract violations fail the build.

- Heavy feature dependencies stay outside all initial chunks, including shared vendors.
- Landing, new-instance, instance-overview, and database-explorer component splits must
  exist in async chunks. Their route configuration may remain eager.
- Shiki's Oniguruma engine and WASM entrypoints are forbidden in every emitted chunk.
  Its JavaScript engine, `oniguruma-to-es`, and `oniguruma-parser` remain allowed when deferred.

Rules live in `scripts/rsdoctor-bundle-contracts.ts`, using Rsdoctor's
[custom rule API](https://rsdoctor.rs/guide/rules/rule-custom). They follow concatenated
modules and ignore tree-shaken modules; `cross-chunks-package` stays off because of
known route/CSS false positives. An `onCheckEnd` hook fails only these contracts because
the installed Rsdoctor 1.6.4 forwards even error-level findings as compiler warnings.
Update the explicit route sentinels when intentionally
renaming those routes. Ordinary local `bun run build` keeps its existing byte-budget gate;
use `build:profile` for graph enforcement.
