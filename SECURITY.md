# Querylane security

## Reporting a security issue

Querylane 0.2.0 is affected by the issues described in the [0.2.1 security update](docs/security-0.2.1.md). Include reports about older installations if the issue may also affect current code.

Use **Report a vulnerability** on the [repository security page](https://github.com/querylane/querylane/security) when available. If the private reporting button is absent, open a GitHub issue asking a maintainer for a private contact channel. Keep the issue limited to that request. Share technical details only in private.

Include the version, installation method, impact and a minimal reproduction using disposable data. Omit credentials, connection strings, sensitive query text and production logs. Please use a local test installation for verification.

## Deployment boundary

Querylane has no built-in authentication. All callers share one [anonymous role](docs/authorization.md). Ordinary installations default to admin access when the authorization section is omitted. PostgreSQL sees the configured login for each instance. Keep normal installations on loopback or behind an authenticating proxy or trusted private network. Protect every RPC as well as the frontend.

- Keep initial setup private. For preconfigured deployments set `disable_setup: true`. A configured installation stays configured if the meta database goes offline.
- When using a reverse proxy, preserve Host and list each external origin in `http.public_origins`. Include the scheme and non-default port. CORS is only needed for a separate frontend. Neither control authenticates clients.
- Leave `http.trusted_proxies` empty unless the immediate proxy overwrites X-Forwarded-For with one verified client IP. Trust only that proxy's CIDR. Missing, invalid and multi-address headers fall back to the socket peer.
- Use dedicated logins with the minimum privileges each instance needs. Keep superuser, privileged file access, server program execution and other administrative privileges out of the workbench. A read-only transaction can still call functions, consume resources and reveal data. Bound database resources independently.
- Restrict outbound access with `instance_targets.allowed_cidrs` and network policy. Keep the meta database separate from managed instances.
- `read_only: true` disables instance mutations, connection tests on configured installations and materialized view refresh. It still permits workbench queries. Use `disable_setup` separately to turn off initial setup.
- Keep the instance encryption key with your backups. Embedded installations also need the adjacent `<data_path>.key` file for PostgreSQL login. Protect the entire directory and its backups as secrets. Never commit these files.

## Optional public demo policy

Use `demo_mode: true` only with isolated, disposable synthetic data. It requires an external meta database and at least one configured instance. Keep the meta database, managed instance, credentials, storage and network isolated from production. The policy does not supply user authentication or guarantee availability.

The default demo permits status, aggregate activity and metrics, catalog browsing and bounded previews in user schemas of the configured database. The grid excludes PostgreSQL system schemas. Review **all** catalog metadata, labels, object names, definitions and visible rows before sharing. Only use instances whose entire catalog is suitable for public display.

A custom anonymous role can add PostgreSQL role and extension browsing and bounded individual cell fetches. SQL requires both explicit permissions and `demo_allow_sql: true`. SQL can access objects and functions available to the configured PostgreSQL role, including system catalogs. Grid controls and API redaction cannot limit this access. Verify database permissions, privacy and resource isolation before enabling it. See the [interactive demo example](docs/authorization.md#public-demo).

Visitors with `activity.read` can see connection counts grouped by PostgreSQL `application_name`. Use public-safe application names for every client connected to the demo instance.

Setup changes, instance edits and tests, query insights, administration, refresh, raw session lists, connection settings and bulk table streaming remain unavailable in demo mode. Users can save results already delivered to their browsers.

The demo limits requests to 256 KiB and RPC messages to 2 MiB. Row previews are capped at 100 rows and a 1 MiB page budget. It permits up to eight simultaneous API requests per client IP and 32 per process. SQL, validation, plans and live row and cell requests share two slots per IP. The deadline is five seconds or the configured shorter live query limit. Apply edge rate limits and resource quotas separately.

`GET /healthz` returns 204 whenever the process serves HTTP and does not depend on the meta database; use it for liveness. `GET /readyz` returns 204 when the meta database is available and the application has installed its services, or 503 while unavailable. In demo mode it also checks that instances are managed through configuration. Verify managed database availability and permissions separately. Both health paths skip Host and Origin validation for `GET` and `HEAD`, so Kubernetes probes (which address the pod IP) and container health checks work without listing an internal origin. They return no data.

See [the configuration reference](docs/reference-config.yaml) and [deployment guide](docs/site/get-started/deploy-querylane.mdx).
