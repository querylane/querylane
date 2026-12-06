---
"@querylane/frontend": patch
---

Harden standalone CLI startup and version reporting: exit non-zero (`1`) with a single error line when `querylane server start` fails to bind so `systemd` `Restart=on-failure` works reliably, align `ConsoleService` build version with `querylane --version`, display `dev` and non-numeric build versions (such as `edge-<sha>`) without a `v` prefix in the About metadata panel, and publish CLI installation documentation.
