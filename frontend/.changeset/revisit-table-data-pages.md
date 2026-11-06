---
"@querylane/frontend": patch
---

Prevent stale pagination state from resurfacing after reverting filters/sorts/tables, allow one-click recovery to page 1 when a page cursor expires or is invalidated, omit page totals contradicted by the cursor or an empty later page, and preserve same-token pagination round trips.
