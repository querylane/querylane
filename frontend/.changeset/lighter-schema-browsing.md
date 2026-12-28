---
"@querylane/frontend": patch
---

Opening Data Explorer now downloads less JavaScript. Table grids, view details, and the schema map load when you open them. The map keeps column names visible when a column is both a primary and a foreign key. Closing search no longer announces stale results to screen readers.

Large database and role maps lay out faster. Creating a connection ignores repeated submissions during validation, and editing credentials discards a pending test result. Closing a SQL tab no longer restores a canceled plan.

Refreshing an instance now requests only the data you can read. Storage trends remain visible without live activity access. You can keep editing a connection while draft review loads, and Undo includes the first approved agent edit.

Inspecting table metadata no longer fetches or refreshes rows. The row drawer won’t save a preview as an empty file, and expanding a large value no longer blocks a full download. SQL Workbench stays usable without catalog access. You can register a connection when the instance list is unavailable.
