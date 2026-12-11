# Investigation and architecture decisions

This directory records bounded investigation outcomes, non-negotiable constraints, and concrete reopen gates so maintainers and coding agents do not re-litigate unproved frontend or tooling ideas without new evidence.

## Index

| Record | Scope | Source checkpoint |
| --- | --- | --- |
| [Bounded UI investigation decisions](./bounded-ui-investigations.md) | Frontend investigations `Q08` and `E01`–`E09` (code splitting, caching/persistence, local stores, renderer, metadata fetching, column layout/visibility, chart gestures, visual CI artifacts, overflow tooltips, theme bootstrap) | `main` at `bca89031` |

## Related references

- Formal Architecture Decision Records live in [`docs/adr/`](../adr/).
- Frontend coding standards, toolchain rules, and UI SDK contracts live in [`frontend/AGENTS.md`](../../frontend/AGENTS.md), [`frontend/quality/README.md`](../../frontend/quality/README.md), and [`frontend/src/components/querylane-ui/README.md`](../../frontend/src/components/querylane-ui/README.md).
- Relative Markdown links and record structure in this directory are verified by `bun run docs:test` ([`scripts/docs-decisions.test.ts`](../../scripts/docs-decisions.test.ts)).
