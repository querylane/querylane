# Querylane 0.2.1 security update

**Draft release notes.** Version 0.2.0 is affected. Upgrade to the patched release when available, including installations that listen only on localhost. Until then, keep access restricted, close unused local instances and avoid privileged PostgreSQL logins.

This update restricts browser access, prevents API callers from selecting environment secrets or reusing stored credentials for changed connections, protects embedded PostgreSQL and closes the setup path during startup outages. It also narrows workbench statements and bounds query results.

## Upgrade steps

1. Stop the old process and back up the meta database and matching instance encryption key. Back up the entire Querylane directory for embedded installations.
2. Configure `http.public_origins` for reverse proxies, including any external port. Preserve Host. Point health checks at `GET /healthz` (liveness) or `GET /readyz` (readiness). These skip the Host check; other paths, including `/`, now answer 403 for an unlisted Host. The old single wildcard CORS setting now means same-origin access. Other wildcard patterns are rejected.
3. Review API-managed credentials. Replace any environment references with fresh inline credentials or use trusted YAML configuration. Re-enter a password when changing the host, port, username or TLS settings of a password-protected connection. For API updates include the replacement credential in the field mask.
4. On first startup, Querylane rotates the legacy embedded administrator password and transfers metadata ownership to a dedicated non-superuser login. Keep `<data_path>.key` and `instance-secret.key` with the database from now on. A downgrade to the old binary requires restoring the matching pre-upgrade backup.
5. Check readiness and normal browsing. Confirm that shared installations still require authentication at the proxy. If unauthorized access may have occurred, review private logs and rotate affected database and environment credentials. Preserve the existing encryption key until stored credentials can be recovered or migrated.

Workbench execution and explain accept SELECT, WITH, VALUES, TABLE and SHOW entry points, subject to PostgreSQL syntax and privileges. SQL result batches are limited to 8 MiB and row payloads to 64 MiB total per execution. The default workbench timeout remains 60 seconds with a configurable lower ceiling. Shorter PostgreSQL statement timeouts are preserved.

Querylane now supports an [anonymous role and configurable permissions](authorization.md). All callers still share one identity. Ordinary installations without an authorization section retain admin access. Update the frontend and backend together so the browser receives the new effective permissions and workbench limits.

Public demo restrictions are opt-in. See [SECURITY.md](../SECURITY.md) for deployment boundaries and configuration.
