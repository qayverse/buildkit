# BuildKit API & Backend delivery checklist

This standalone root tracker covers the 15 Backend (`apps/api`) phases, aligned 1:1 with [UI-CHECKLIST.md](UI-CHECKLIST.md) (`BE-01`–`BE-15` ↔ `UI-01`–`UI-15`). A checked box (`[x]`) means the behavior has implementation **and** verification evidence. Open boxes (`[ ]`) include unbuilt work, pending live database/provider verification, and cross-phase integrations.

Owner priorities remain P0 for FR-14, FR-15, FR-16, FR-18 and FR-22 and P1 for FR-17, FR-19, FR-20 and FR-21. Retain the approved stack ([ADR-008](docs/architecture/decisions/ADR-008-approved-core-stack.md)): NestJS, Prisma, PostgreSQL (Supabase), Redis/BullMQ, and Zod. Keep one source of truth for schemas and deterministic rules; AI assists authoring only and never performs authoritative live pricing.

For every phase verify: Zod request/response contracts, tenant isolation and role authorization, PostgreSQL RLS and migrations with rollback notes, optimistic concurrency (`ETag` / `If-Match`) or idempotency keys where applicable, rate limiting, error handling, structured logs without PII/secrets, and automated unit + integration tests against real PostgreSQL before closing.

---

## BE-01 · API foundation, contracts and database core (Aligns with UI-01)

Establish NestJS core plumbing, shared contracts, Prisma schema, migrations, RLS, queues and rate limiting.

- [x] NestJS application bootstrap, global validation/exception filter and request context (`apps/api/src/main.ts`, `common/http-exception.filter.ts`, `common/request-context.ts`)
- [x] Zod schema validation helper and shared DTO contracts (`common/zod-validation.ts`, `common/contracts.ts`)
- [x] Health check endpoint (`health/health.controller.ts`)
- [x] Initial Prisma schema for `users`, `workspaces`, `memberships`, `business_profiles` (`apps/api/prisma/schema.prisma`)
- [x] Initial PostgreSQL migrations and rollback scripts verified against live PostgreSQL
- [x] PostgreSQL Row-Level Security (RLS) policies and tenant session context (`SET LOCAL`) enforced in DB
- [x] Redis connection and BullMQ queue/worker foundation for async jobs
- [x] Distributed rate limiting and safe `429` (`Retry-After`) handling (fail-closed on sensitive endpoints)
- [x] CORS, security headers, body size limits and OpenAPI spec generation
- [x] Local phase verification and handoff

### BE-01 evidence and remaining review

- Local `pnpm --filter @buildkit/api lint`, `typecheck`, `build`, `prisma:validate`, `prisma:generate` and the original 16 unit/in-memory tests (`auth-jwt.spec.ts`, `two-tenant-isolation.spec.ts`, `validation.spec.ts`) exist.
- Local PostgreSQL migrations, transaction-local RLS, Redis/BullMQ, fail-closed distributed limits, HTTP controls and generated OpenAPI are now verified. See apps/api/FOUNDATION-LOCAL.md. Hosted Supabase verification remains deferred.

---

## BE-02 · Authentication, sessions and tenant isolation (Aligns with UI-02)

Verify Supabase JWTs, user/membership state, workspace guards and role-based access control end to end.

- [x] Supabase JWT verification using `jose` (`auth/supabase-jwt.verifier.ts`) and `AuthGuard` (`auth/auth.guard.ts`)
- [x] Session endpoint `GET /auth/session` returning user and active workspace memberships (`auth/auth.controller.ts`)
- [x] Tenant context guard and `@RequireRoles(...)` decorator (`tenancy/tenant-context.ts`)
- [x] Workspace list/create/get and initial profile get/patch with `ETag` / `If-Match` (`workspaces/workspaces.controller.ts`, `workspaces/workspaces.service.ts`)
- [x] Studio `/auth`, `/auth/callback` and `/api/workspaces` wired to `apps/api` with verified token forwarding (live Supabase env pending)
- [x] Disabled user (`users.disabled_at`) and disabled/revoked membership rejection verified against real local PostgreSQL
- [x] User provisioning / first-login sync (`users` row upsert on valid Supabase token in `GET /auth/session`)
- [ ] Live Supabase project + PostgreSQL integration tests (expired tokens, wrong audience/issuer, revoked sessions, cross-tenant denial)
- [ ] Phase verification and handoff

---

## BE-03 · Onboarding discovery, templates and save/resume (Aligns with UI-03)

Power guided setup, adaptive questioning, template recommendations and persistent resumable sessions.

- [x] Discovery session table/model (`discovery_sessions`) with revision and `ETag` conflict handling (FR-15)
- [x] `POST /workspaces/:workspaceId/discovery-sessions` and `PATCH` / `GET` resume endpoints
- [x] Industry-specific adaptive question graph engine (versioned rules, skip irrelevant questions, reuse confirmed profile facts) (FR-18)
- [x] Smart template recommendation scoring and explanation endpoint (FR-14 — deterministic ranking, no AI required per click)
- [x] System template catalogue and `template_versions` seed/contract
- [x] Onboarding completion transaction (persist workspace profile + initial widget draft)
- [x] Rate-card upload handoff flag/trigger from onboarding (`rateCardUploadRequested`; full ingestion in BE-08)
- [ ] Phase verification and handoff (live PostgreSQL migration & Studio UI-03 integration pending)

---

## BE-04 · Dashboard summaries and workspace overview (Aligns with UI-04)

Serve authorized workspace metrics, recent tools, activity feed and usage quotas.

- [x] `GET /workspaces/:workspaceId/overview` (counts, views, leads, conversion, period comparison)
- [x] Recent tools query scoped by tenant and current membership
- [x] Workspace activity feed / audit events endpoint (`GET /workspaces/:workspaceId/activity`)
- [x] Usage & subscription quota summary endpoint (`GET /workspaces/:workspaceId/usage`)
- [x] Global workspace search endpoint (`GET /workspaces/:workspaceId/search` — tools, templates, leads)
- [x] Getting-started checklist progress derivation from real workspace state
- [ ] Phase verification and handoff (live PostgreSQL migration & Studio UI-04 integration pending)

---

## BE-05 · My Tools and template library APIs (Aligns with UI-05)

Manage widget lifecycle, drafts, versions, search/filtering and template library operations.

- [x] `widgets` and `widget_versions` Prisma models (`Widget`, `WidgetVersion`, `TemplateFavorite`; migrations & RLS pending live DB)
- [x] `GET /workspaces/:workspaceId/widgets` (search, status filter, sort, cursor pagination, `includeDeleted`)
- [x] `POST /workspaces/:workspaceId/widgets` (from template, prompt draft, or blank with initial `WidgetVersion` v1)
- [x] `GET /workspaces/:workspaceId/widgets/:widgetId` detail + version history
- [x] Duplicate, rename (`If-Match`), archive, restore and soft-delete endpoints with role checks (`owner`/`admin`/`editor`)
- [x] Template library endpoints (`GET /templates`, `GET /templates/:id`, category/industry filters, workspace favorites)
- [x] Local PostgreSQL migration and connected Studio tools/template lifecycle verification (INT-02). Hosted authentication verification remains deferred.

---

## BE-06 · Universal widget schema and visual builder persistence (Aligns with UI-06)

Provide a single canonical schema for all authoring paths, autosave conflict protection and side-effect-free simulation.

- [x] Canonical `UniversalWidgetSchema` (Zod + `GET /schemas/universal-widget` JSON Schema) supporting fields, multi-step sections, results, branding/theme and lead/WhatsApp config
- [x] Draft autosave endpoint (`PATCH /workspaces/:workspaceId/widgets/:widgetId/draft`) with `ETag` / `If-Match` stale-write rejection (`428` / `409`)
- [x] Undo/checkpoint version snapshot creation and restore (`POST .../checkpoints`, `POST .../checkpoints/:versionNumber/restore`)
- [x] Live Sample Customer Mode evaluation endpoint (`POST /workspaces/:workspaceId/widgets/:widgetId/simulate`) (FR-16)
- [x] Strict guarantee & test that sample simulation writes zero production leads, analytics events, notifications or billing usage
- [ ] Phase verification and handoff (live PostgreSQL & Studio UI-06 builder integration pending)

---

## BE-07 · Deterministic rules and pricing engine (Aligns with UI-07)

Execute all widget calculations, visibility and eligibility deterministically with browser/server parity.

- [x] Shared pure-TS restricted expression & AST evaluator (`apps/api/src/rules/expression.ts` — no `eval` / `Function` / arbitrary JS)
- [x] Conditional field/step visibility and validation rule evaluation (`apps/api/src/rules/rules-engine.ts`)
- [x] Formula evaluation with explicit decimal/currency/rounding policy (`apps/api/src/rules/decimal.ts` — `half_up`, `half_even`, `ceil`, `floor`)
- [x] Lookup tables (`exact` / `range`), tier/slab pricing matrices (`flat` / `progressive`) and recommendation/eligibility rules
- [x] Cycle detection, max recursion/expression depth, invalid type rejection and division-by-zero protection
- [x] Golden fixture suite and property tests proving deterministic parity (`apps/api/test/rules-engine.spec.ts`)
- [ ] Phase verification and handoff (Studio UI-07 browser integration pending)

---

## BE-08 · AI authoring, document ingestion and rate cards (Aligns with UI-08)

Enable natural-language tool generation, PDF/Excel/CSV rate-card extraction and rate-change detection safely.

- [x] AI provider adapter with strict JSON schema output, timeouts, bounded retries and cancellation (`AbortSignal`) (`apps/api/src/authoring/ai-provider.adapter.ts`)
- [x] `POST /workspaces/:workspaceId/ai/generate-draft` (prompt → clarification questions → structured widget draft)
- [x] `POST /workspaces/:workspaceId/ai/propose-edit` (natural-language edit → diff proposal; never auto-publishes)
- [x] AI usage metering, per-workspace credit/rate limits (`ai_usage_events`) and prompt-injection / untrusted-output sanitization
- [x] Signed upload URLs for PDF, Excel and CSV rate cards/menus/catalogues (MIME, magic-byte & size limits)
- [x] Document-extraction processor (parse CSV/structured rates, attach source provenance & confidence flags; BullMQ Redis worker wiring pending live Redis)
- [x] Extracted data review & human correction/confirmation endpoints (`POST .../rate-cards/jobs/:jobId/confirm`)
- [x] `rate_cards` and `rate_card_versions` models + library endpoints
- [x] Rate-card change detection & diff engine (FR-20 — creates reviewed draft, never silently alters live prices)
- [ ] Phase verification and handoff (live AI provider key, Redis/BullMQ & Studio UI-08 integration pending)

---

## BE-09 · Review, approval, publishing and distribution (Aligns with UI-09)

Freeze immutable versions, enforce business approval and expose allowlisted public projections.

- [x] Pre-publish schema, rule and fixture validation (`assertVersionValidForPublish`)
- [x] Business approval endpoint (`POST .../versions/:versionId/approve`) recording approver identity, timestamp and checksum (`owner`/`admin` only)
- [x] Publish, unpublish and rollback endpoints with `If-Match` concurrency/race protection (only one active published version per slug)
- [x] Allowlisted public projection endpoint (`GET /public/widgets/:slug`) stripping all private workspace/draft metadata
- [x] Expiring & revocable secure preview link tokens (`preview_tokens`, `POST .../preview-links`, `DELETE .../preview-links/:tokenId`, `GET /public/previews/:token`)
- [x] Shareable client approval workflow (FR-17 — expiring invite, exact checksum, identity/consent evidence; `canPublish: false`)
- [x] Embed host/CSP headers (`frame-ancestors`), `<script>`/`<iframe>` loader config and QR destination URL lifecycle
- [ ] Phase verification and handoff (live PostgreSQL & Studio UI-09 integration pending)

---

## BE-10 · Customer runtime, server recalculation and submissions (Aligns with UI-10)

Serve public widgets, recalculate prices on the server and capture consented submissions reliably.

- [x] Public evaluation endpoint (`POST /public/widgets/:slug/evaluate`) executing server-side deterministic rules
- [x] Stale-version / stale-price detection (`versionChecksum` mismatch -> `409 STALE_WIDGET_VERSION`)
- [x] Smart add-on recommendations evaluation with explanation and accept/decline tracking (FR-19)
- [x] Public quotation/lead submission endpoint (`POST /public/widgets/:slug/submissions`) with `Idempotency-Key`, consent version/timestamp and honeypot/rate-limit protection
- [x] Multilingual message contract & locale-independent canonical arithmetic (`en`, `ur`, `es`, `nl`, `ar` — `GET /public/locales/:locale`) (FR-21)
- [x] Customer confirmation receipt generation (`receiptCode` + optional pre-filled WhatsApp inquiry URL)
- [ ] Phase verification and handoff (distributed Redis rate limiter & Studio UI-10 customer widget integration pending)

---

## BE-11 · Leads CRM, WhatsApp, notifications and analytics (Aligns with UI-11)

- [x] Persistent lead workflow, optimistic revisions, follow-up dates, private notes, migrations and tenant/role restrictions.
- [x] Connected leads inbox/detail/search/filter, actual server persistence and responsive local browser journey.
- [x] CSV export with spreadsheet formula neutralization and bounded 5000-row exports; owner/admin personal-data erasure removes contact, answers, notes and related audit content.
- [x] Validated WhatsApp click-to-chat follow-up and public quotation inquiry links. Optional WhatsApp provider messaging remains deferred.
- [x] Transactional notification outbox, restricted PostgreSQL worker role, BullMQ delivery, bounded retries/intake, idempotency, consent preferences and signed unsubscribe. Local delivery captures actual email artifacts; live Resend delivery requires hosted configuration.
- [x] Deduplicated consented view/start ingestion; authoritative calculate/submit events; simulation writes no production events. Anonymous public inserts preserve RLS without granting analytics SELECT.
- [x] Bounded UTC time-series, funnel, abandonment, source/device/country aggregation and analyst-safe counts without PII. Country is explicitly unknown until a trusted source is configured.
- [x] Owner decision recorded: physical analytics retention postponed to [FUT-001 / P1](FUTURE-WORK.md#fut-001--p1--analytics-retention-policy-and-cleanup). No deletion duration is authorized.
- [x] Owner decision recorded: trusted country attribution postponed to [FUT-002 / P1](FUTURE-WORK.md#fut-002--p1--trusted-visitor-country-attribution). Country remains unknown.
- [x] Local core verification — 66 backend tests, actual PostgreSQL/Redis, notification failure/retry/capture, RLS/PII/tenant denial, browser CRM journey, types/lint/build and migration rollback.
- [x] Owner-approved local BE-11 scope closed with the two P1 deferrals above. Hosted verification remains pending; BE-12 was subsequently authorized separately below.

## BE-12 · Business profile, teams, invitations and webhooks (Aligns with UI-12)

Manage reusable business facts, multi-workspace teams, outbound webhooks and data governance.

- [x] Central Business Profile (FR-22) versioned facts, provenance (`source`, `version`) and override precedence (`widget override > confirmed fact > template default`)
- [x] Profile-change impact detector proposing draft diffs without live repricing
- [x] Team invitation model & endpoints (hashed invite tokens, expiry, revoke, accept)
- [x] Member role update & removal with last-owner protection
- [x] Workspace audit log recording sensitive actions (publish, approve, role change, profile update, export, delete)
- [x] Outbound webhooks (HMAC-SHA256 signed payloads, exponential backoff retries, delivery logs)
- [x] Owner-approved weekly activity digest scheduling, local delivery capture and channel-specific opt-out
- [x] Full workspace data export and account/workspace deletion workflow
- [x] Phase verification and handoff — local scope verified; hosted credentials/testing remain deferred

---

## BE-13 · Subscriptions, billing and entitlements (Aligns with UI-13)

Enforce plan limits, integrate payment provider webhooks and handle upgrades/downgrades safely.

- [x] Plan & entitlement configuration (Free, Creator, Business, Agency, White-label — widget limits, branding removal, AI credits, team seats)
- [x] Entitlement guard / quota enforcement middleware across widget creation, publishing, AI and leads
- [x] Checkout session & billing portal session endpoints
- [x] Signed billing webhook handler (signature verification, idempotent event log, out-of-order event safety)
- [x] Upgrade, downgrade (preserving existing drafts without data loss), cancellation and dunning state transitions
- [x] Local phase verification and handoff (hosted Polar verification remains pending)

---

## BE-14 · Platform administration and operations (Aligns with UI-14)

Provide minimum internal admin controls, observability and abuse/suspension tooling.

- [x] Separate platform-admin RBAC + MFA requirement and strict audit logging
- [x] Admin workspace & user inspection, suspension and reactivation endpoints
- [x] Global template catalogue management (publish/deprecate system templates)
- [x] AI usage, token cost and provider health monitoring endpoints
- [x] Queue depth, dead-letter job inspection and system health endpoints
- [x] Local phase verification and handoff (hosted MFA/provider verification remains pending)

---

## BE-15 · Integration, security and release verification (Aligns with UI-15)

Verify the complete backend against live dependencies, security invariants and performance budgets.

- [x] Local end-to-end authenticated owner + public customer journeys verified between `apps/studio` and `apps/api`
- [x] Local real PostgreSQL + RLS + two-tenant isolation denial tests passing
- [x] Numerical boundary, decimal rounding and browser/server parity tests passing
- [x] Local concurrency, `ETag` conflict, publish race, duplicate submission and queue retry/cancel tests passing
- [x] Local rate-limit overload (`429`) and Redis-outage fail-closed tests passing
- [x] Local security review, production dependency audit, secret scan and backup/restore rehearsal completed
- [x] Measured local API/public-evaluation p95 and query-count baselines recorded (production load remains pending)
- [ ] Remote CI green and owner release sign-off (local workflow/gates are implemented; awaits owner push and hosted verification)

### BE-15 local evidence and pending release gates

- Final controlled service suite: **99 passed / 25 files**, with the three performance cases intentionally run separately; then **3/3 measured performance cases passed**. Initial worker contention/timeouts were reproduced and resolved by pausing the competing normal worker and serializing checks; no feature assertions or existing timeouts were relaxed. See [local release record](docs/releases/BE15-LOCAL.md).
- Local loopback HTTP p95, 30 samples after three warmups per endpoint: overview **49.30 ms**, public projection **41.82 ms**, public calculation **108.90 ms**, against the proposed 500 ms target. Maximum query events including transaction/setup statements: **64 / 12 / 8** respectively. [Measurement details](docs/releases/BE15-PERFORMANCE.json). These are not production load/SLO results.
- Backup/restore: PostgreSQL 17.9 archive restored into a unique scratch database; all **38 table counts** matched, **33 RLS-enabled tables** restored, context-free restricted reads denied and scoped owner read succeeded. Existing 22-migration rollback rehearsal passed again. Original DB preserved.
- Production dependency advisory audit: **0 reported advisories / 452 production dependencies** at run time. Pinned Gitleaks history scan: 48 commits scanned, no findings after the documented exact empty-setting false positive. Final staged-change hygiene is checked before commit.
- Owner publishing and an independent public share/embed/review runtime are connected; the actual anonymous customer submission, lost-response retry, receipt and owner CRM journey passed against signed local auth and real PostgreSQL. All 9 source connected journeys passed (2.0 minutes); 9 targeted UI/security regressions passed (12.6 seconds). Final merged acceptance references follow on completion.
- Hosted Supabase/Auth/Storage/Resend/Polar, hosted ingress, production load/availability, container image scanning, remote CI execution and existing manual screen-reader checks remain pending. Main merge and all deployments require the owner instruction.

## Backend audit and integration sequence

Audit baseline `fc8d74d` passed 39 tests across 11 files, TypeScript and ESLint. These runs use unit/in-memory fixtures. Live PostgreSQL, RLS, Redis, external providers and frontend integration remain unverified.

The implementation and wiring order is recorded in [API-INTEGRATION-PLAN.md](API-INTEGRATION-PLAN.md). Begin with BE-01/02 foundation gaps, wire onboarding and tools, align the canonical builder/rules schema, then integrate authoring, publishing and public runtime. Build BE-11 through BE-14 with their frontend consumers, and complete BE-15 against real infrastructure.

BE-08 binary PDF/XLSX extraction currently requires supplied parsed rows or OCR output. The Redis/BullMQ worker and distributed limits remain pending. Existing upload and structured extraction implementation does not close those live processing gates.

Completed backend and frontend integration stages are to be merged into `development` and verified together. Push remains an owner action. No combined development readiness is claimed by this audit.

### BE-01/02 local foundation completion evidence

- Real PostgreSQL 17.9 applies all three migrations. Restricted runtime-role tests cover two tenants, pooled context isolation, disabled users, revoked memberships, suspended workspaces and atomic workspace creation.
- Migration SQL rollback was rehearsed transactionally on a separate empty local database. Full backup/restore remains BE-15.
- Redis 7.4.8 tests cover shared limiter state, safe 429 Retry-After, refused connections, and BullMQ job execution/deduplication. Existing Redis 5 remains untouched.
- Local configuration files were generated with different random app/migration passwords and are Git-ignored. Hosted Supabase credentials remain blank by owner instruction.
- Typecheck, lint, build, Prisma validation and all 49 local backend tests passed. Production dependency audit reported no findings. The combined suite includes real-service tests and existing in-memory regressions.
- Runtime rejects owner, superuser and BYPASSRLS database connections. Narrow migration-owned policy functions do not grant those privileges to the application.

### INT-01 local integration follow-up

Studio has a production browser journey against signed local auth, real NestJS and PostgreSQL. It covers onboarding, saved tools, server price parity and foreign-tenant denial. The API now preserves all seven Studio templates and stores the initial canonical version. Connected tools queries are bounded at the database. Hosted Supabase and remaining UI lifecycle integration are still open.

### INT-02 through INT-04 local progress

- Connected tools/templates and canonical builder are committed on their owning branches and merged into development.
- Local document ingestion now processes real CSV/XLSX/text-PDF bytes using private uploads, Redis/BullMQ and resource-limited worker threads. Confirmed rates persist across reloads.
- Production AI no longer returns canned configurations. Four official provider adapters validate structured results. Local SDK HTTP tests cover valid/invalid output; hosted credentials remain deferred.
- 62 backend tests pass, including final-credit concurrency and failed-provider refunds. Connected production browser tests cover reviewed uploads. Version-to-widget rate binding remains open and no full BE-08 completion is claimed.

### BE-11 core handoff

Backend CRM and notification delivery plus connected Studio screens are locally verified. Follow-ups, notes, exports, reporting, consent changes and erasure use authenticated API data. Local notification delivery is labelled as capture rather than external email delivery. Hosted Supabase/Resend verification remains deferred by the owner.

The owner explicitly postponed analytics retention and trusted-country ingress. Both remain open as P1 items in [FUTURE-WORK.md](FUTURE-WORK.md), outside the accepted BE-11 local closure. Their implementation still requires a later instruction; no automatic deletion policy has been approved. No FORCE RLS control was removed; a rejected earlier design was replaced by scoped recipient-context helpers, and the real database test verifies FORCE remains enabled.

The owner subsequently authorized BE-12 and weekly digest delivery, including connected frontend implementation and local tests. BE-12 was closed first; the owner subsequently authorized BE-13 below. The current stop is before BE-14. Keep implementation simple, reuse existing code and run focused checks without repeating successful suites unless a subsequent change requires it.


### BE-12 / INT-08 local closure

- Business profile/fact versions, override precedence, profile history and explicitly reviewed draft impacts are connected to Studio. Published versions are preserved.
- Teams use hashed expiring/revocable invitations, actual local email capture, signed-in recipient acceptance, optimistic revisions and serialized last-owner protection. Concurrent ownership and disabled-account boundaries are verified.
- The existing restricted worker delivers weekly digests, invitations and HMAC-signed webhooks with bounded durable retry. Digests deduplicate by weekly period and support independent opt-out. No new service was introduced.
- Owner exports include records and actual uploaded source bytes. Confirmed disposable-workspace tests physically remove populated records/files; account tests verify application erasure and rejection of old authenticated access. FORCE RLS remains enabled.
- Evidence: 75 tests across the complete 21-file local regression suite passed. Following final ownership/delivery guards, all 11 focused BE-12 tests passed (four domain/security and seven real PostgreSQL/Redis journeys). API/Studio lint, types and builds passed; the 15-migration transactional rollback rehearsal passed.
- Both implementation branches are merged into development. The merged API/Studio builds and production browser Settings journey passed, including a second signed-in recipient, fact binding and impact application, persisted preferences, webhook setup, complete archive download, destructive confirmation and a 390px layout. Backend commit `ddc2776`; frontend commit `b858edd`.
- Local API health returned 200 and the restricted delivery worker was restored. Hosted Supabase Auth/Storage/Resend verification and existing manual screen-reader listening remain deferred; no production-readiness or measured performance claim is made. Retention and trusted-country attribution remain P1 deferrals. BE-13 is not started. No push was made.


### BE-13 scope and provider decision

The owner approved Polar.sh plus a provider-neutral, explicitly local signed-event sandbox and env-configurable reasonable prices/limits. Implement only BE-13 and its frontend integration; BE-14 remains unauthorized. See [ADR-009](docs/architecture/decisions/ADR-009-polar-billing.md) and [BE13-LOCAL.md](apps/api/BE13-LOCAL.md). Local transport testing does not claim hosted payment verification. Retain all previous hosted/manual deferrals.


### BE-13 / INT-09 local closure

- Backend `602be1b` and frontend `2726ca4` are merged into development (`6537f5c`). Merged Prisma generation, API build and Studio production build passed. The merged signed-auth billing browser journey passed (1 test, 18.8 seconds), including upgrade settlement, invoice download, cancellation/resume, scheduled downgrade, preserved drafts and 390px layout.
- Backend full local service suite passed 89 tests / 23 files against PostgreSQL and Redis. The final payment-focused suite passed 12 tests after the hosted checkout concurrency guard; all three existing billing UI regressions passed. Source lint/types passed and the complete 20-migration rollback rehearsal passed. Logs are local ignored `tmp/be13-*` artifacts.
- Polar transport/signatures were verified with an isolated local provider fixture; actual hosted Polar credentials, products, real settlement/tax and public webhook delivery remain pending. Existing hosted Supabase and manual screen-reader deferrals remain unchanged. Local evidence does not establish production readiness.
- Plans and quotas use the server catalogue, with env-configurable prices/limits. Hosted payment failures stay unavailable; explicit local simulation never silently replaces a real payment. BE-14 is not started. No push was made.


### BE-14 / INT-10 source verification

Owner authorized local BE-14 and frontend wiring, with no BE-15 work. Separate support/operator identities require verified signed aal2 and an explicit expiring DB grant; owner membership never grants administration. Scoped workspace/user suspension and safe restoration, template activation/retirement, audit/idempotency/revision protection, AI token metadata/optional configured-rate cost estimates and three-queue health/failure inspection are implemented. See [BE14-LOCAL.md](apps/api/BE14-LOCAL.md) for contracts, boundaries, limits, local setup/env, migrations and rollback.

Backend full local suite: 96 tests / 24 files passed (317.33 seconds); final focused admin/Redis/provider-telemetry suite: 11 tests / 3 files passed (54.28 seconds). Signed MFA, absent/expired/revoked grants, foreign workspace denial, normal tenant isolation, private-table denial, concurrent replay, stale revisions, user/workspace recovery, template preservation and separate admin 429 limits are covered. All 22 migrations passed isolated rollback rehearsal. API lint/types/build and OpenAPI export passed. Final combined handoff remains pending until the production browser/build checks complete.


### BE-14 / INT-10 local closure

- Backend `ba00963` and frontend `1f134d2` are merged into development (`16912a3`). Merged Prisma generation, API build and Studio production build passed. The merged signed-auth administration journey passed (1 test, 16.2 seconds), including real scoped suspension/restore, template retirement/reactivation, audit, same-origin denial and a 390px viewport.
- Backend evidence: 96 tests / 24 files passed; final focused checks: 11 tests / 3 files passed. Source browser acceptance passed; all 3 existing UI-14 regressions passed, including axe and 320px layout. Actual mobile overflow found during acceptance was fixed and retested without weakening assertions or increasing timeouts. All 22 migrations passed the isolated rollback rehearsal. Changed-file credential-pattern scan and final diff checks passed.
- Local API health returned 200 and the restricted delivery worker was restored. Existing premium components/styles were reused; no dependencies or infrastructure providers were added. Snapshot/query/job bounds and connection cleanup are documented; no production latency or bundle-budget claim is made.
- Hosted Supabase MFA enrollment/challenge, actual hosted provider verification and prior hosted/manual screen-reader deferrals remain pending. Local signed fixtures are not hosted MFA verification. BE-15 is not started; no push was made.


BE-15 source acceptance: API and Studio lint/types/build, 99 service regressions, 3 per-endpoint performance cases, 9 connected journeys, 9 targeted UI/security cases, dependency audit, Git-history/staged Gitleaks checks, 38-table backup/restore and 22-migration rollback passed. No hosted services were provisioned or tested and no main merge/push/deployment was performed. Combined development handoff passed as recorded below.


### BE-15 / INT-11 local closure

- [x] Backend `9858a12` and frontend `e9be1f5` merged into development (`6cc4f1a`); merged API/Studio production builds and public runtime budget passed.
- [x] Merged owner publication/customer calculation/consented submission/idempotent retry/CRM/unpublication journey passed (1 test, 17.8 seconds).
- [x] Source evidence: 99 service tests, 3 isolated performance cases, 9 connected journeys and 9 targeted UI/security regressions; 38-table backup/restore, 22-migration rollback, dependency audit and history/staged secret scans passed. See docs/releases/BE15-LOCAL.md.
- [ ] Remote CI, hosted/provider verification, production load/availability and existing manual screen-reader checks remain pending. Main merge, push and deployment require the owner's next instruction.


### Owner-authorized hosted Supabase foundation

- [x] Configured hosted database connected; 22 Prisma migrations applied and checksums verified; separate restricted API/delivery roles provisioned; runtime DATABASE_URL corrected and duplicate connection entries removed.
- [x] Five configured non-fixture plans seeded; ES256 JWKS and private 10 MiB CSV/PDF/XLSX bucket verified. Direct browser-role application-table access revoked.
- [x] Hosted owner/foreign-tenant/cross-user RLS boundaries verified using rollback-only synthetic writes; actual Prisma strict-TLS connection and worker privilege boundaries passed.
- [x] Hosted signed private upload/read/HEAD/delete and anonymous denial passed. Missing-object HTTP 400 compatibility fixed; five focused tests, types/build/lint/format passed.
- [ ] Railway API/worker and Redis, public ingress and actual frontend Auth journeys, Resend/Polar/AI providers, hosted backup/load and existing manual gates remain pending. See docs/operations/supabase-hosted-setup.md and ignored Railway env handoff files. No Supabase CLI db push, main merge or deployment performed.
