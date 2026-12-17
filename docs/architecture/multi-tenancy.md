# Multi-tenancy

Approved integration: NestJS verifies Supabase Auth tokens; Prisma connections require explicit tenant scope and restricted database roles. Supabase Auth does not automatically apply caller-specific RLS to Prisma. See [Supabase security](../security/supabase-security.md) and [database optimization](../engineering/database-optimization.md).

Status: proposed specification; approval pending. No implementation exists.

Workspace is the tenant. Every tenant-owned row has workspace_id UUID NOT NULL, FK workspaces(id), and UNIQUE(workspace_id,id). Every tenant-to-tenant FK includes workspace_id, preventing cross-workspace references even when application authorization fails. Global template catalogue and identity users are explicit exceptions.

NestJS derives the actor from the verified Supabase subject. Current membership authorizes workspace access on every request/job. Never infer authority from request workspace IDs or stored schema fields. Repository methods require a validated TenantContext. PostgreSQL RLS uses transaction-local workspace context, ENABLE and FORCE RLS on tenant tables, and an application role that is neither owner nor BYPASSRLS. Set context and all queries in one transaction; pooled connections must not retain tenant state. Separate migration role is unavailable to application processes. Verify with two tenants on real pooled connections, failed transactions and parallel workers. [PostgreSQL documents owner/superuser bypass behavior](https://www.postgresql.org/docs/current/ddl-rowsecurity.html).

| Role | Read config | Edit | Approve/publish | Leads | Billing/members |
| --- | --- | --- | --- | --- | --- |
| owner | yes | yes | yes | yes | yes |
| admin | yes | yes | yes | yes | members, not owner transfer |
| editor | yes | yes | no | no | no |
| analyst | approved/public metadata | no | no | assigned lead access | no |

Approval requires current owner/admin membership and reauthentication within 15 minutes; publication rechecks current permission and approval validity. Sole-owner business approval is allowed but audited; four-eyes approval is future policy. Platform admin is a separate privileged identity, MFA and time-bounded support grants; never an implicit member of all tenants. Record reason and audit every access.

Public requests resolve publication slug to an internal workspace/version using a narrowly scoped publication repository, then enter tenant context. Public endpoints cannot accept arbitrary tenant IDs. Opaque identifiers do not replace authorization. Jobs carry tenant ID and actor/purpose, load from durable trusted records and reauthorize at execution for user-requested mutations.

Account deletion and tenant deletion differ: removing a user revokes sessions/membership, preserves required audit attribution as pseudonymous IDs. Tenant deletion suspends delivery immediately, then purges per retention policy and backup expiry; do not cascade away accounting/audit evidence accidentally.
