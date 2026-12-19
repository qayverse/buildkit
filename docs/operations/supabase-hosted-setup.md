# Supabase hosted setup and release gates

The owner authorized provisioning the configured Supabase project. This record does not approve production deployment or assert complete hosted acceptance. No Supabase CLI migration history is introduced: Prisma is the schema source of truth. Do not run `npx supabase db push`, `prisma db push`, reset or local fixture/provisioning scripts against this project.

## Provisioned

- All 22 committed Prisma migrations applied to the previously empty application schemas.
- Separate `buildkit_app` and `buildkit_delivery_worker` LOGIN roles: NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOINHERIT, NOBYPASSRLS. No runtime-owned tables.
- API has current application table DML and private capability-function access, excluding migration metadata and direct private admin/delivery access. Worker has only the existing explicit delivery-function grants, not tenant table access. Future migrations require grant review; no broad future-object defaults were added.
- Direct anon/authenticated/PUBLIC access to application tables revoked. API authorization and existing RLS remain authoritative. No Auth or Storage provider schema was migrated.
- Five non-fixture billing plans provisioned from the existing configured catalogue: creator $9/month or $90/year, business $29/$290, agency $69/$690, white-label $129/$1290, plus free. Values remain integer USD cents in the database/env. No payment call or subscription created.
- Existing private `buildkit-private` bucket verified: 10485760-byte limit and CSV/PDF/XLSX MIME allowlist. Existing ES256 JWKS discovery returned HTTP 200.
- Duplicate DATABASE_URL and DIRECT_URL entries removed from ignored API env; runtime URL now uses buildkit_app rather than postgres.

## TLS and environment handoff

Public Supabase CA is checked in at `apps/api/prisma/supabase-ca.crt`, downloaded over HTTPS from `https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt`. SHA-256 fingerprint: `80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA`. This is a public CA certificate, never a private key. Update it deliberately when the provider changes its chain.

Prisma URL: `sslmode=require&sslaccept=strict&sslcert=supabase-ca.crt`; certificate path resolves relative to the Prisma schema. Verified with the installed real Prisma client. Node-postgres delivery-worker URL: `sslmode=verify-full&sslrootcert=prisma/supabase-ca.crt`, when started from apps/api. Local env uses absolute Windows paths; do not copy those paths to Railway. Never disable TLS verification to bypass a chain error.

Ignored handoff files, created locally and never committed:

- `apps/api/.env.railway.api`: restricted runtime connection, portable CA path, production mode, Polar selection, local webhook allowance disabled. Migration/admin DIRECT_URL excluded. Fill API_PUBLIC_URL, STUDIO_ORIGIN and CORS_ALLOWED_ORIGINS before importing. Review remaining provider/AI settings.
- `apps/api/.env.railway.worker`: separate session-pooler delivery credentials, portable CA path. Fill actual domains, RESEND_API_KEY and verified NOTIFICATION_FROM. Shared NOTIFICATION_SIGNING_KEY must match API. Retain private Storage settings for approved deletion jobs.
- `apps/api/.env.worker.hosted`: same worker credentials with a local absolute CA path for diagnostics; not a Railway import.

Railway Redis references resolve inside Railway, not on a developer laptop. Do not replace a private reference with public access just to run local diagnostics.

## Commands and credentials

API build from repository root:

```sh
pnpm --filter @buildkit/api prisma:generate && pnpm --filter @buildkit/api build
```

API start: `pnpm --filter @buildkit/api start`. Healthcheck: `/api/v1/health`. Delivery worker is a separate service with start command `pnpm --filter @buildkit/api exec node dist/crm/notification.worker.js`. Do not use the local notifications:start script: it requires a local .env.worker file.

The completed initial migration needs no further push. Future migrations run once in a controlled migration job using admin DIRECT_URL and `prisma migrate deploy`; retain admin secrets outside running API/worker environments. Supply any required schema-resolution env only in the migration/build context. Reapply reviewed grants for new objects. Back up before changes to a populated database; do not reset to recover a failed deployment.

## Remaining hosted acceptance

Railway API/worker deployment and private Redis PING, public ingress/health, actual frontend origins/CORS and Supabase redirect URLs, real sign-up/login/refresh and cross-workspace browser journeys remain unverified. Resend sender/provider delivery and Polar products/credentials/signed real webhooks remain pending. Do not treat local billing simulation as production payment processing. Configure AI provider credentials/models if enabling AI authoring. Backup/PITR coverage, restore rehearsal against hosted backups, provider limits and production load require deployment review. Prior manual screen-reader and BE-11 P1 retention/trusted-country deferrals remain unchanged.

## Verified results

All 22 finished migration checksums match the repository (allowing Prisma-compatible LF/CRLF variants). There are 34 RLS-enabled application tables. No direct anon/authenticated/PUBLIC application-table grants remain.

Hosted checks passed: transaction-pooler runtime login with restricted flags/no owned tables; denied migration metadata/private admin/delivery schema access; actual owner bootstrap/write/read; foreign-tenant read/update denial and cross-user insert rejection; rollback cleanup and empty-context isolation; separate session-pooler worker login/function access with tenant/admin access denied. All synthetic database writes were rolled back.

Real hosted signed CSV upload, authenticated HEAD, byte-exact download, anonymous public-URL denial, delete and post-delete absence passed. The synthetic object was removed. The actual Prisma engine also connected using strict CA TLS, including the portable relative certificate path.

Hosted Storage returns HTTP 400 with NoSuchKey/statusCode 404 for an absent object. The API now confirms this with a bounded-time range request after an ambiguous HEAD response; it preserves failures for invalid credentials/missing buckets. All 5 focused HTTP tests, strict typecheck, compilation, changed-file ESLint and formatting passed. No broader source feature change was made.

No production-readiness claim is made: the hosted acceptance gates above remain pending. Temporary redacted evidence is under ignored tmp/hosted-* files.

