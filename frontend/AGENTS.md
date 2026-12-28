## Quality checks
For every frontend change, make sure you run formatter, linter, type checker, build, and tests, before you commit.

<!-- opensrc:start -->

## Source code reference

Source code for dependencies is available in `opensrc/` for deeper understanding of implementation details.

See `opensrc/sources.json` for the list of available packages and their versions.

Use this source code when you need to understand how a package works internally instead of stopping at its types or interface.

### Fetching additional source code

To fetch source code for a package or repository you need to understand, run:

```bash
bunx opensrc <package>           # npm package, for example: bunx opensrc zod
bunx opensrc <owner>/<repo>      # GitHub repository, for example: bunx opensrc vercel/ai
```

<!-- opensrc:end -->

## Toolchain

- Use Bun for packages and Go Task for multi-step workflows. Run these commands in `frontend/`, or use `task frontend:<name>` at the repository root.
- Use `bun run typecheck`: native `tsrs`, then the pinned TypeScript 7.1 nightly cross-check.
- Use Biome/Ultracite, type-aware Oxlint/shadcn, and full React Doctor scans. Keep warnings fatal.
- Read `quality/README.md` when changing rules, coverage, or tool versions. Fix findings; do not add directives, per-file waivers, nested quality configs, generated-looking authored files, or ignored source paths.
- Run `task quality:gate` before delivery, plus browser/E2E checks for behavior changes.
- Do not install ESLint or Prettier alongside these tools.
- Do not use `rm -rf` except for: node_modules, dist, .next, build, .cache, .turbo, coverage
- Do not use `git push --force` (use `--force-with-lease`)
- Do not use `git reset --hard`

## Commit format

All commits must follow: `type(scope): description`
- **Types**: feat, fix, refactor, style, test, docs, chore, perf, ci, build, revert
- **Scope** required, for example: `feat(frontend):` or `fix(frontend):`
- Description: lowercase first letter, no trailing period, 5-72 chars

## Code quality

- Run `bun run format` before finishing
- Run `bun run typecheck` before finishing
- Do not add heavy dependencies to production: moment (use date-fns), lodash (use lodash-es), jquery, core-js, classnames (use clsx)
- Use kebab-case for all filenames (`my-component.tsx`, not `MyComponent.tsx`)

## React rules

- Use functional components only. React Compiler requires them.
- Use SDK-enhanced controls from `@/components/ui/querylane/` or their `@/components/ui/` foundations instead of raw interactive HTML elements such as `<button>`, `<input>`, or `<select>`.
- Do not use `dangerouslySetInnerHTML` without DOMPurify
- Do not use `eval()` or `new Function()`
- Do not assign `.innerHTML` directly
- Do not use TypeScript escape-hatch casts or suppression comments; fix the types instead
- Do not remove focus outlines (`outline: none`)
- Do not use manual `useMemo` / `useCallback` / `React.memo` (React Compiler handles this)
- Icon-only buttons must have `aria-label`
- Buttons must have onClick, asChild, type="submit", or disabled
- Prefer `<Link>` over `onClick + navigate()`
- Import directly from source files instead of using barrel imports (re-exports from index files).
- Use `{ passive: true }` on `addEventListener('scroll'|'touchstart'|'wheel')`
- Use dynamic `import()` or `React.lazy()` for heavy deps (`chart.js`, `d3`, `three.js`, `pdf-lib`)
- When writing `useEffect`, use named function expressions: `useEffect(function syncDocumentTitle() { ... }, [title])`

## Tailwind CSS

- Use Tailwind utility classes instead of inline `style={{}}`.
- Use design tokens instead of raw hex or RGB colors in `className` or CSS.
- Fix specificity instead of using `!important`.
- Use a `variant` prop instead of overriding visual styles (`bg-*`, `text-*`, `border-*`) on registry components.

## Environment variables

- Import environment variables from `@/env`, which validates them with t3-env and Zod. Do not access `process.env.X` directly.
- All env vars must be declared in `src/env.ts`

## Accessibility

- All `<img>` must have `alt` attribute
- Clickable `<div>` / `<span>` must have `role`, `tabIndex`, and keyboard handler
- `role="combobox"` requires `aria-expanded` and `aria-controls`
- `role="dialog"` requires `aria-label` or `aria-labelledby`
- `role="tablist"` requires child `role="tab"` elements

## Zustand

- Use `create<T>()()` double-parens (not `create<T>()`)
- Use `useShallow` for multi-value selectors
- Use `persist` middleware instead of direct localStorage

## State and data

- Use zustand for client state, TanStack Query for server state
- Do not use raw `useQuery` / `useMutation` when ConnectRPC is available (exception: `useTransport`/`callUnaryMethod` pattern with `@connectrpc/connect` imports)
- Protobuf v2: use `create(Schema, { ... })`. Do not construct messages as object literals with `$typeName`.
- Protobuf v2: use Standard Schema + protovalidate as react-hook-form resolver instead of duplicating validation in Zod

## shadcn/ui and Tailwind on Base UI, enhanced with UI SDK

- Keep `@base-ui/react` as the foundation for standard controls. Base UI owns their keyboard, focus, popup, and selection behavior; SDK enhancements must not stack another interaction state machine on them.
- Preserve generic SDK/WebMCP discovery through the explicit passive adapters in `features/ui-agent`. Bind the actual native control, declare exact actions, publish async pending/error state, and carry secret/hidden/manual markers through portals.

- Keep shadcn’s `base-vega` preset and the Protoform registry in `components.json`. From `frontend/`, preview a registry import with `task registry:preview -- <item>`. Add new components or stage updates outside the app and merge them manually. Never pass `--overwrite` against the app: both UI directories contain Querylane-owned styling and agent adapters.
- Before changing UI SDK usage, follow the [Querylane UI guide](src/components/ui/querylane/README.md) and read the relevant installed SDK docs via `node_modules/@ui-sdk/react/docs/llms.txt`.
- UI SDK owns `data-slot`; app-owned styling hooks use `data-querylane-slot`.
- SDK primitives and adapted Input/Select changes use source-aware SDK callbacks, honoring cancellation while updating the real application state. Keep credentials secret, query results hidden, and sensitive final actions marked `data-agent-confirm`.

### Core composition and agent drafts

- For a new composed primitive, read the installed SDK's `docs/core.md`, `docs/rendering.md`, and `docs/agents.md`. Keep its behavior framework-independent and its React/Tailwind facade in the existing UI layer; declare the exact agent action allowlist.
- Verify owned primitives with SDK `checkServer`, `checkPattern`, and `checkDirection` where applicable, plus a real consumer flow. Native WebMCP coverage lives in `e2e/journeys/agent/agent-drafts.e2e.test.ts`; only its disposable test browser enables the experimental feature.
- WebMCP tools are on by default with no user-facing switch; preserve per-action approval and the manual-write boundary. Draft history owns only `DRAFT_KEYS` from `features/agent-drafts/instance-draft.ts`, never credentials, SQL/results, or database operations. Keep its leaf observation anchor free of unrelated controls. Bind async subscriptions to the committed primitive instance and recheck route/session/current values after approval; speculative render handles are not lifetime identities.

## Test policy (all contributors and coding agents)

- The shared lint gate requires every error from Ultracite 8.4.2 (core, React, shadcn and Playwright), the 8.3.2 `noJsxPropsBind` check, and all 34 Landmines 0.4.0 rules. See [the policy](docs/testing/landmines.md). Fix the cause of a finding; do not add test allowlists, suppressions, or runner shortcuts.
- Import named Rstest test APIs, not `rs` or `rstest`. Do not skip, focus, invert failures, retry, or override timeouts in a test or suite. Do not import fixtures or helpers into production code.
- Test an observable behavior at the strongest practical boundary. Keep one owner for each contract. Use the real implementation and SDK; use a loopback HTTP fixture only for controlled upstream responses. Await visible state, completion, or an explicit event, not a fixed delay, a recorder poll, or a retry.
- Colocate module tests. Use `<subject>.unit.test.ts`, `<subject>.integration.test.tsx`, or `<subject>.browser.test.tsx` to choose the Rstest project; Playwright journeys use `*.e2e.test.ts`. Name support files `*.fixture.ts` and `*.test-utils.ts`.
- Group siblings by responsibility rather than filename prefix. Keep source modules within 500 lines, six exports and 20 files per directory. Put new workflows in `Taskfile.yaml`, not custom package scripts. Infer implementation return types. Type the receiving value or use `satisfies` where the contract needs context. Keep durable rationale in docs or the PR, not inline narration.
