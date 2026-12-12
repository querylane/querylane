# Authorization

Querylane assigns one anonymous role to everyone who can reach the server. An authenticating proxy can restrict who reaches it. Querylane does not use a proxy username, forwarding header or client IP to grant permissions.

**An ordinary installation with no authorization section grants admin access.** This preserves the local single-user workflow. Keep the listener private. Use an explicit role for a shared environment and restrict the underlying PostgreSQL account.

## Choose a role

For a configured installation where colleagues need to browse tables and run read-only SQL, start with this configuration.

```yaml
authorization:
  anonymous_role: analyst
read_only: true
disable_setup: true
```

| Built-in role | Capabilities |
| --- | --- |
| `viewer` | Instance list and overview, aggregate activity, catalog, roles, extensions, metrics, paginated rows and individual cell values |
| `analyst` | Viewer capabilities plus read-only queries, validation, plans, bulk row streaming and query insights with SQL text removed |
| `admin` | All registered permissions, subject to deployment and lifecycle restrictions |

The built-in roles have stable names. You can also define a role with an explicit permission list. This example provides a catalog and aggregate activity without live data browsing.

```yaml
authorization:
  anonymous_role: support
  roles:
    support:
      permissions:
        - instances.read
        - catalog.read
        - activity.read
        - metrics.read
```

Use lowercase role names starting with a letter, followed by letters, digits, underscores or hyphens, up to 63 characters. An empty permission list grants only public status access. An unknown permission, unknown role or redefinition of a built-in role fails validation. Configure custom roles in the file. The anonymous role can also be selected with `QUERYLANE_AUTHORIZATION__ANONYMOUS_ROLE`.

On a valid file reload, new RPCs use the updated grants. An in-flight stream keeps its original decision. Invalid changes leave the last valid configuration in effect. To return to admin access explicitly set `anonymous_role: admin`. Removing the authorization section on a running server retains the last explicit policy until restart. Restart to change the deployment profile, database targets, transport settings or resource budgets. Reload open browser tabs to refresh the permissions used by the UI.

## How permissions combine

The server enforces each RPC's declared requirement, then checks the target or additional request options. A role can only use capabilities that the installation permits. The UI gets the resulting global grants from `GetConsoleConfig`. The console and onboarding status RPCs are public, with paths and diagnostic information filtered by permission.

| Permissions | Scope |
| --- | --- |
| `instances.read` | List and inspect registered instances |
| `instances.connection.read` | See connection details on permitted instance responses |
| `instances.create`, `instances.update`, `instances.delete`, `instances.test` | Manage or test instance connections. The registration flow uses both test and create. |
| `catalog.read` | Database, schema, table and view metadata, including definitions |
| `roles.read`, `extensions.read` | Inspect PostgreSQL roles, grants and extensions |
| `data.read` | Browse paginated rows |
| `data.read_cell` | Request full cell values. Requires data.read, including for FULL mode in grid and bulk requests. |
| `data.export` | Stream bulk rows. Requires data.read. Users can always copy or download results already sent to their browsers. |
| `sql.query`, `sql.validate`, `sql.explain` | Read-only execution, database-backed validation, and plans. EXPLAIN ANALYZE requires both sql.explain and sql.query. |
| `views.refresh` | Refresh materialized views |
| `activity.read` | Live health and activity summaries, including application names and connection counts per application |
| `activity.sessions.read` | Individual sessions, including usernames, client addresses and query text |
| `metrics.read`, `runners.read` | Historical metrics and background job status |
| `insights.read`, `insights.query_text.read` | Query insights, with a second grant for SQL text |
| `admin.read` | Operator dashboards, including server identity and process metadata |
| `diagnostics.read`, `system.paths.read` | Infrastructure details in responses and local configuration paths |
| `setup.manage` | Initial setup, setup progress and the bootstrap connection test |

`read_only` removes instance changes, managed connection testing and refresh. YAML-managed connections also disable instance changes and tests. Initial setup is separate. Use `disable_setup` to turn it off. A configured server stays closed to setup throughout a meta database outage.

## Public demo

`demo_mode: true` without a role selects a conservative browsing policy. An interactive demo requires a deliberate opt-in. The following settings are additions to a configuration that already defines an external meta database and isolated, disposable instances.

```yaml
demo_mode: true
demo_allow_sql: true
read_only: true
disable_setup: true
authorization:
  anonymous_role: visitor
  roles:
    visitor:
      permissions:
        - instances.read
        - catalog.read
        - activity.read
        - metrics.read
        - roles.read
        - extensions.read
        - data.read
        - data.read_cell
        - sql.validate
        - sql.explain
        - sql.query
```

Review all catalog contents, role names, memberships, grants and visible rows before enabling these features. The demo excludes setup, instance management, administrative data, raw sessions, query insights, refresh and bulk row streaming even if a role requests them. Full grid requests are reduced to previews. Individual cell retrieval is bounded. Workbench execution is limited to the configured database of each instance, 500 rows, 2 MiB of row payload and at most five seconds. SQL, validation, plans and live row or cell reads share two concurrent slots per client address.

**An SQL grant exposes what the PostgreSQL login can access through SQL.** Grid restrictions on system schemas, API redaction and disabled bulk export do not constrain SQL's object access. Read-only transactions can invoke functions, consume resources and reveal information about other sessions. Before enabling anonymous SQL, independently verify database grants, function privileges, session privacy, isolation and resource budgets. Use only synthetic data. See [SECURITY.md](../SECURITY.md).

## Identity and auditing

All live access to an instance uses its configured PostgreSQL login. PostgreSQL logs identify that login. Querylane currently cannot attribute a query to an individual visitor. Treat database role membership, object ownership, function execution rights and row-level security as part of the authorization design. Give each instance only the database access its audience may exercise.

## Adding an RPC

Declare a public or permission requirement in the protobuf method options. Define new permission keys and effects in [authorization.proto](../proto/querylane/authz/v1alpha1/authorization.proto), review built-in roles, add response and request checks for optional capabilities, and run `task proto:generate`. Contract tests and startup validation reject missing or invalid method requirements.
