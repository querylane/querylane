---
"@querylane/frontend": patch
---

Add Rsdoctor 2 Agent CLI analysis workflow (`bun run analyze`, profiler report exclusion, native compilation-error contracts) and opt-in `@tanstack/redact@0.3.1` build mode (`bun run build:redact` / `QUERYLANE_RENDERER=redact`) with compatibility patches and dual-renderer CI verification, keeping native React as the untouched default.
