# Local foundation

Run commands from the repository root unless a command specifies `apps/api`.

## Configuration

`node scripts/setup-local-env.mjs` creates ignored `.env.local-services`, `apps/api/.env` and `apps/studio/.env.local`. It generates different random migration and runtime database passwords and preserves existing complete configuration. Supabase keys remain blank until the owner configures the hosted project. Use `http://127.0.0.1:3000` as the canonical Studio origin.

`DATABASE_URL` uses the restricted `buildkit_app` role. `DIRECT_URL` is reserved for migrations and local provisioning. Runtime startup rejects database superusers, table owners and BYPASSRLS roles. Never use migration credentials in Studio or runtime configuration.

The frontend worktree needs its own `.env.local`. The local setup copied this only when it was absent. Next.js environment changes require a server restart.

## Services and migrations

The reproducible service definition is `compose.local.yml`. With Docker available, run `docker compose --env-file .env.local-services -f compose.local.yml up -d`. It binds PostgreSQL to `127.0.0.1:54329` and Redis to `127.0.0.1:63799`. Redis uses noeviction and bounded job retention. These settings are local development configuration.

On this Windows machine Docker was unavailable. Local verification used integrity-checked PostgreSQL 17.9 binaries and the community Redis 7.4.8 Windows build, extracted under ignored `tmp/` directories. Existing Redis 5 was preserved. The temporary servers bind only to loopback. Their data and logs live under `tmp/postgres-data` and `tmp/redis-data`.

From `apps/api`, run:

1. `pnpm exec prisma migrate deploy`
2. `pnpm db:provision-local`
3. `pnpm test:services`

Local provisioning is restricted to a loopback `buildkit_local` database and the `buildkit_app` role. Run it after new helper functions are added so the runtime role receives the reviewed function grants. The migration role owns policies and narrow SECURITY DEFINER lookup helpers. It is unavailable to the runtime. No BYPASSRLS role is created. Lookup tables retain table-owner visibility to avoid policy recursion. Business tables use FORCE RLS.

Every Prisma model operation runs within an interactive transaction with transaction-local user, tenant, public slug, token hash and idempotency context. Existing multi-operation transactions reuse their current transaction. Membership and suspension checks read current database rows. The transaction test verifies that context clears after rollback and remains isolated under concurrent tenant requests.

`pnpm db:verify-rollback` applies all three migrations inside a transaction on a separate empty `buildkit_migration_check` database, rolls back and verifies that no public tables remain. This checks transactional rollback of the migration SQL. Production recovery still requires a reviewed backup/restore rehearsal. Never reset a shared or hosted database to reproduce this check.

## Runtime and HTTP

`pnpm --filter @buildkit/api dev` loads the API `.env`. `pnpm --filter @buildkit/api worker:start` runs the compiled bounded foundation health-check worker after a build. Actual document/email processors are separate feature integrations.

The distributed limiter atomically shares fixed-window IP read/write buckets across instances. Writes permit 30 requests/minute and reads 120. Overload returns 429 with Retry-After. Redis failure returns 503 with Retry-After. Limits can be disabled only in nonproduction environments. Unit test configuration disables external Redis calls explicitly. `test:services` adds real Redis/BullMQ checks, including a refused Redis connection.

HTTP JSON bodies are limited to 256 KB and form bodies to 32 KB. CORS includes Idempotency-Key, If-Match and exposed Retry-After. Helmet sets security headers while permitting the public publishing controller to choose its own embed frame policy.

`pnpm openapi:export` generates `apps/api/openapi.json` from controller routes. `OPENAPI_ENABLED=true` exposes local `/api/docs`. Canonical widget JSON schema is available through the existing schema endpoint. Generated OpenAPI route metadata does not replace runtime Zod validation.

## Verification and deferred items

Local foundation evidence includes migrations applied on real PostgreSQL, restricted-role tenant denial and context isolation, disabled users, revoked memberships, suspended workspaces, atomic workspace creation, rollback SQL, real Redis quotas/outage, BullMQ deduplication, HTTP controls and existing backend regressions.

Hosted Supabase issuer/JWKS rotation, provider session revocation freshness and hosted pooling remain deferred by the owner. Local JWT fixtures verify the application boundary without claiming a hosted-provider test. Production limiter tuning, workload performance and backup recovery remain BE-15 gates.

Sources for local tooling and transaction behavior are [Prisma transactions](https://www.prisma.io/docs/orm/v6/prisma-client/queries/transactions), [BullMQ connections](https://docs.bullmq.io/guide/connections), [PostgreSQL Windows test binaries](https://www.npmjs.com/package/@embedded-postgres/windows-x64) and the [Redis Windows development build](https://github.com/redis-windows/redis-windows/releases/tag/7.4.8).
