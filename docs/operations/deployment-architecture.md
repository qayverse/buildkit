# Repository and deployment architecture

Status: proposed architecture; owner approval pending. Targets are not measured results.

## Proposed structure (do not scaffold in this phase)
```text
apps/studio        Next.js App Router UI on Vercel
apps/api           NestJS REST/OpenAPI backend on Railway
apps/runtime       independently built public renderer shell
apps/worker        background process entry
packages/contracts strict versioned DTOs/schema definitions
packages/engine    pure typed deterministic evaluator
packages/renderer  shared public-safe rendering semantics
packages/server    private modules shared by NestJS and workers, including Prisma access
```
Use pnpm workspaces and Turborepo. Keep Studio controls in Studio and provider adapters beside their consumers. Promote a module to a separate package only for a real shared dependency or a required isolation boundary. Contracts stay framework-free. Engine depends on contracts and decimal.js. Renderer imports only public-safe contracts and evaluation code. Reject imports from server, Studio, document or AI paths in the runtime build. API and worker can use one Docker image with different entry commands and credentials.

Initial deployment: Vercel frontend/public assets; Railway NestJS backend and independent BullMQ workers; Supabase PostgreSQL/Auth/private Storage; Redis for jobs and distributed limits. Select compatible regions and bound total Prisma connections across replicas. Scale backend/workers independently. No infrastructure is provisioned. See [scalability strategy](scalability-strategy.md).

## Environments and delivery
Development: local synthetic fixtures and disposable services; test: CI isolated DB/storage; staging: production-like but separate accounts/secrets; production: restricted deploy role and named operator. No production data copied into lower environments. Promote Railway images by digest. Record the Vercel deployment identifier, source revision and public build settings. Never promote staging credentials.

GitHub Actions proposal: pinned action SHAs, minimal token permissions, untrusted PRs receive no secrets, locked package install, format/lint/types/tests/security gates, SBOM/image scan, deploy staging, smoke and approval gate before production. Prefer short-lived cloud credentials. No workflow or deployment created now.

Migrations run as one authorized job with dedicated role: expand schema, deploy compatible app, backfill in bounded batches, validate, contract later. Assess locks/statement timeout and backup first. Rollback application to previous compatible image; irreversible data changes require forward repair/restore plan, not an assumed down migration. Verify health, auth, tenant denial, known calculation, publication and quote receipt after release. Canary failure stops rollout and preserves active version artifacts.

Database pool initial app max10, worker max5 per replica with provider headroom; enforce global capacity before scaling replicas. Shutdown stops intake, drains bounded requests and releases BullMQ locks and resources.
