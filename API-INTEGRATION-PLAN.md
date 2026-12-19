# Backend audit and phased API integration

## Verified baseline

Audited backend commit `fc8d74d`. The backend worktree was clean at inspection. Existing backend tests passed with 39 tests across 11 files. Backend TypeScript and ESLint passed. These are local unit and in-memory integration results. Real PostgreSQL, hosted Supabase, Redis and external provider verification remain open.

Frontend delivery is on `frontend` through `4223861`, with its changes included in local `main`. The backend branch contains BE-03 through BE-10 commits beyond its shared baseline. Keep changes on the owning branch and integrate both into `development` after the backend and wiring gates below pass. Push remains an owner action.

## Backend status at the original audit

| Phase | Implemented code                                                                                         | Remaining work                                                                                                              |
| ----- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| BE-01 | NestJS bootstrap, contracts, health, Prisma core                                                         | Real migrations and rollback, database RLS/context, Redis/BullMQ, distributed limiter, remaining HTTP hardening and OpenAPI |
| BE-02 | JWT verification, provisioning, sessions, membership guards, workspaces/profile                          | Hosted Supabase sessions, revoked/disabled state and real two-tenant database tests                                         |
| BE-03 | Adaptive discovery, recommendations, save/resume, completion transaction                                 | Database migration verification and Studio contract integration                                                             |
| BE-04 | Overview, activity, usage, search and setup progress                                                     | Wire actual dashboard data and verify tenant metrics                                                                        |
| BE-05 | Widgets CRUD, versions, favorites and template endpoints                                                 | Database verification and Studio lifecycle integration                                                                      |
| BE-06 | Universal widget schema, draft conflicts, checkpoints and simulation                                     | Align frontend builder representation and verify persistent autosave                                                        |
| BE-07 | Restricted AST rules, decimal policies, matrices, cycles and fixtures                                    | Replace duplicated frontend pricing with a compatible shared contract and verify browser/server parity                      |
| BE-08 | Provider adapter, AI proposals, upload metadata, CSV/structured row processing, rate review/version/diff | Real storage upload, binary PDF/XLSX extraction or OCR, queue worker, distributed limits and live provider verification     |
| BE-09 | Approval, publishing, rollback, public projection, preview/client tokens, distribution configuration     | Wire frontend response shapes and verify independent actors, database races, revocation and actual embed/QR behavior        |
| BE-10 | Public evaluate, stale checksums, add-ons, consented/idempotent submission, locales and receipts         | Distributed rate limiting and real public-widget integration                                                                |
| BE-11 | Some public submission data originates in BE-10                                                          | CRM APIs, qualification, safe exports/deletion, notification workers, analytics ingestion/aggregation and retention         |
| BE-12 | Basic profile/workspace operations originate in BE-02                                                    | Profile provenance/impact proposals, invitations, member lifecycle, outbound webhooks, export/deletion                      |
| BE-13 | Dashboard usage summary exists                                                                           | Plan/provider decisions, authoritative entitlements, checkout/portal, signed webhooks and subscription transitions          |
| BE-14 | Health endpoint exists                                                                                   | Admin MFA/RBAC/support scope, inspection and suspension, template management, usage/queue observability                     |
| BE-15 | Local tests exist                                                                                        | Real infrastructure, end-to-end wiring, security/performance, backup/restore and CI evidence                                |

Checked implementation boxes in BACKEND-CHECKLIST.md must be read with their open handoff gates. No backend phase is fully release-verified yet.

## Start here

Begin with BE-01 and BE-02 closure. Establish disposable real PostgreSQL and Redis test environments, reviewed migrations, tenant database context, role/RLS checks and bounded distributed rate limits. Retain hosted credentials in untracked environment configuration. Infrastructure verification must precede accepting live multi-tenant customer data.

In parallel with the contract design, capture the canonical API schemas and the frontend mismatch inventory. Implement and wire one complete journey per stage below. Do not wait until BE-14 to discover frontend contract differences.

## Wiring order and acceptance

| Stage  | Backend work                                                                          | Frontend wiring                                                                       | Required evidence before closing                                                                                                                      |
| ------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| INT-00 | BE-01/02 infrastructure, HTTP/CORS/body controls, migrations, RLS, distributed limits | Environment configuration and authenticated proxy error contract                      | Real PostgreSQL migration/rollback, two tenants, denied roles, Redis outage/429, secret hygiene                                                       |
| INT-01 | Existing session, workspace, profile and discovery routes                             | UI-02/03 login, workspace selection, onboarding save/resume                           | Owner creates a workspace and finishes setup across sessions; stale updates recover; expired and revoked sessions are rejected                        |
| INT-02 | BE-05 templates and widget lifecycle                                                  | UI-05 list/search/pagination, details, edit/duplicate/rename/archive/delete/favorites | Every mutation survives reload and remains tenant-scoped; preserve drafts on partial failure                                                          |
| INT-03 | BE-06/07 canonical schema and deterministic evaluator                                 | UI-06/07 builder, autosave, checkpoints, rules and simulation                         | Browser/server golden parity, decimal boundaries, stale saves, undo/restore and zero production side effects from simulation                          |
| INT-04 | Finish BE-08 storage, processors, queues and provider integration                     | UI-08 assistant, clarification/proposals, upload, progress, review and rate approval  | Real CSV/PDF/XLSX samples, hostile files, cancellation, quotas, retry/idempotency and no silent published-price changes                               |
| INT-05 | BE-09 publishing and approvals                                                        | UI-09 approval, publish/unpublish/rollback, links, embed and QR                       | Independent reviewer roles, exact checksums, stale publication rejection, token expiry/revocation and private-field stripping                         |
| INT-06 | BE-10 public runtime                                                                  | UI-10 load by published slug, server evaluation, add-ons, submission and receipt      | Stale pricing recovery, duplicate submission receipt, consent, all five locales, server-authoritative arithmetic                                      |
| INT-07 | Build BE-11 CRM, analytics and notifications                                          | UI-11 inbox/detail, qualification, notes, exports, funnels and breakdowns             | Aggregates reconcile with events, PII restrictions, consent, safe export, retries and retention                                                       |
| INT-08 | Build BE-12 teams, facts, integrations and governance                                 | UI-12 profile, invites/roles, notification preferences, export/deletion               | Last-owner protection, invite expiry/revocation, signed webhook retries, profile-change draft review and deletion/export authorization                |
| INT-09 | Build BE-13 billing and entitlements                                                  | UI-13 plans, checkout/portal, invoices, usage and paywalls                            | Provider sandbox, signed/reordered webhooks, quota concurrency, failed payments and preservation of drafts on downgrade                               |
| INT-10 | Build BE-14 scoped administration                                                     | UI-14 administration screens/actions                                                  | Server MFA, explicit support scope, tenant boundaries, durable audit and suspension recovery                                                          |
| INT-11 | Complete BE-04 metrics using authoritative BE-10/11/13 data                           | Finish UI-04 real overview, trends, usage and search                                  | Counts agree with runtime events, CRM and entitlements; dates and empty states are correct                                                            |
| INT-12 | BE-15 integrated verification                                                         | UI-15 release gates                                                                   | Full owner/customer journeys, load and bundle measurements, accessibility/manual listening, provider failure tests, backups, CI and rollback evidence |

Basic BE-04 tools/activity can be wired after INT-02. Final visitor metrics and subscription usage depend on INT-07 and INT-09.

## Contract reconciliation required

- Frontend local tool IDs, builder documents and simplified rules differ from backend UUIDs, UniversalWidgetSchema and AST rules. Use explicit validated mapping or the shared canonical schema. Do not silently reinterpret numeric or rule data.
- Frontend leads use `closed`; the backend checklist proposes `won` and `archived`. Resolve the workflow and update both contracts before CRM wiring.
- Local AI, publishing, billing and admin routes currently return unavailable responses. Replace them with authenticated bounded proxies matching the real endpoint contracts. Never infer entitlement or authority from browser state.
- Some frontend views use local sample data or browser storage. Mark the connected workspace source explicitly and offer a reviewed, idempotent import for supported local drafts. Preserve local copies until the server confirms import. Handle unsupported schemas with an actionable review state.
- Frontend self-recorded review names do not establish approval authority. Use verified server identities and approved immutable versions.
- Browser events currently describe local preview journeys. Keep simulation isolated from production leads, analytics, notifications and billing during runtime integration.
- Provider redirect responses do not establish paid access. Backend entitlements change only after verified provider state.
- QR destinations and embed settings need actual rendering and host enforcement verification. Binary PDF/XLSX processing currently requires supplied parsed rows/OCR output.

## Branch and merge workflow

1. Implement backend modules and tests on `backend`, preserving unrelated work.
2. Wire their frontend consumers on `frontend` using the agreed contracts, with meaningful commits after each completed integration stage.
3. Create `development` from local `main` when the first integration stage is ready for combined verification. Merge `backend` and `frontend` into it without rewriting either history.
4. Resolve conflicts by preserving approved UI behavior and backend contracts. Run checks on the merged checkout, not only on each source branch.
5. Continue merging verified stage commits into `development`. Leave unresolved hosted checks open and record their exact dependencies.
6. The owner pushes branches. Deployment and a release merge require separate authorization and completed release evidence.

## External decisions and services

PostgreSQL/Supabase and Redis are required for live foundation gates. AI provider credentials, private upload storage, binary extraction/OCR, email/WhatsApp delivery and billing provider/eligible region decisions are required for their respective live stages. Provider-specific configuration can be added when its stage begins. These dependencies do not prevent implementing and testing the remaining local backend modules.

## Local implementation progress

- INT-00 local foundation completed in backend commit 6070f4b. Real PostgreSQL migrations/RLS and Redis/BullMQ tests pass. Hosted Supabase remains deferred by the owner.
- INT-01 now verifies Studio sign-in with local signed JWT fixtures, workspace creation, onboarding completion, saved draft retrieval and server pricing through real NestJS/PostgreSQL. A second identity is denied tenant access. This does not claim hosted Supabase verification.
- Onboarding now converts all seven Studio template/rate selections to canonical server configurations and creates the initial widget version. Invalid stored configurations fail explicitly instead of evaluating default zero prices.
- INT-02 has begun with connected saved-tools listing/filtering/cursor pagination and authoritative simulation. The remaining lifecycle, editing and template-library wiring remains open.

### INT-02 local tools and templates

Connected Studio supports catalogue filtering/favorites, side-effect-free template simulation, blank/template creation, saved versions, rename, duplicate, archive, restore, delete, grid/list display and bounded bulk archive with partial-failure feedback. Lifecycle mutations use optimistic revisions. Personal favorites now have user-scoped RLS, including analyst access.

Verification includes 53 backend tests with real PostgreSQL/Redis, two connected browser journeys, and Studio type/lint/build. Canonical builder wiring is next in INT-03. Hosted identity verification remains deferred.

### INT-03 canonical authoring

Connected builder uses canonical persisted configurations with debounced autosave, ETag conflicts, unsaved-draft download/reload, bounded undo/redo, server checkpoints and side-effect-free sample pricing. Visual settings are generated from the authenticated server JSON Schema, retaining one schema authority. Original browser-local documents remain available without implicit conversion. Creation validates and normalizes canonical configs. PostgreSQL row locks serialize concurrent checkpoint allocation.

Evidence includes 54 backend tests with real PostgreSQL/Redis and a production browser journey for visual pricing edits, autosave, checkpoint restore and a concurrent stale editor. Broader release/accessibility verification remains INT-12. Advanced publishing, AI and customer runtime wiring remain separate pending stages.

### INT-04 local document and AI authoring

Actual private upload endpoints replace the dummy storage URL. Local files use bounded authenticated binary uploads; production selects private Supabase Storage and requires its configuration. BullMQ workers recheck current tenant membership, isolate parsing in bounded worker threads, persist extracted versions and support retries/cancellation. CSV quoting, XLSX binaries and text PDF extraction are verified. Scanned PDFs and formula-bearing spreadsheets require a reviewed text/CSV export.

Studio resources now upload real files, show upload/extraction states, review/correct rates, confirm versions and compare rate changes. Confirmation does not reprice published tools. Structured AI authoring uses pinned official OpenAI, Google, Anthropic and Groq SDK adapters with validated output and reviewed draft application. Deterministic canned authors exist only in test fixtures. Missing provider credentials return unavailable; local HTTP transport tests do not establish live provider verification. AI credit reservation is serialized and failed calls release credits. Concurrent proposals carry their source revision.

Evidence includes 62 backend tests with real PostgreSQL/Redis, a production browser file-upload/correction/confirmation journey, and actual SDK HTTP transport against an isolated loopback fixture. Hosted AI and storage verification remain deferred. Reviewed rate-card binding into calculation rules remains a separate integration gap.

### BE-11 core local integration

Connected customer workspace lives at `/workspaces/leads?workspace=<uuid>` with Inbox, Analytics and Notifications. Server data powers search/status/follow-up filters, detail, notes, optimistic edits, CSV downloads, permanent PII removal, reporting and opt-in notifications. The browser test publishes a real approved test widget through the existing APIs, submits an actual public quotation and manages the resulting lead through Studio.

Notifications use a transactional database trigger and durable outbox. A dedicated non-owner worker role can execute only the delivery capabilities, not query the leads table. Helpers validate the recipient's current active membership and preserve existing FORCE RLS. BullMQ intake is bounded, retries are durable, local capture is idempotent and unsubscribe cancels waiting deliveries. Production requires Resend configuration and HTTPS; no transport guard was weakened.

Verified core includes 66 backend tests, actual CSV/PII/tenant checks, retry-to-local-email capture, real reporting, production browser journey and migration rollback. The owner accepted local BE-11 closure and postponed physical retention and trusted country ingress to [FUTURE-WORK.md](FUTURE-WORK.md), both P1. Hosted services and production release verification remain pending. The owner subsequently authorized BE-12 and weekly digest delivery; stop after BE-12.


### INT-08 / BE-12 local business settings

Connected Settings at `/workspaces/settings?workspace=<uuid>` uses the backend for business facts/history/impact review, explicit tool bindings, members/invitations, personal preferences, weekly digest opt-in, signed outbound webhooks and data export/deletion. Invitation acceptance uses the signed-in recipient account. Existing premium controls and styling are reused. The original browser-local Settings route remains separate for legacy local workspaces.

Delivery reuses the restricted BE-11 worker and outbox capabilities. Digests schedule once per completed weekly period, invitation reissue invalidates old tokens, webhook HMAC retries are bounded, and confirmed cleanup removes scoped records/private files while retaining a durable receipt. See [BE12-LOCAL.md](apps/api/BE12-LOCAL.md) for endpoint behavior, resource bounds, key handling and migration/rollback notes. Hosted verification remains deferred. BE-13 is not started.


INT-08 local acceptance is complete: backend `ddc2776` and frontend `b858edd` were merged into development; merged builds and the extended production browser Settings journey passed. Evidence is recorded in [BACKEND-CHECKLIST.md](BACKEND-CHECKLIST.md#be-12--int-08-local-closure). Hosted checks remain deferred. INT-08 closed first; the owner subsequently authorized INT-09 / BE-13 below.


### INT-09 / BE-13 local billing

Owner-authorized Polar billing uses shared server plans, atomic allocation quotas, owner-only checkout/portal sessions, signed durable webhook reconciliation, explicit local sandbox transitions and env-controlled catalogue configuration. The existing premium billing UI now uses workspace APIs, actual usage, consent, invoices, cancellation/resume and scheduled downgrade. Dashboard quota constants have been replaced by the common entitlement source. See [BE13-LOCAL.md](apps/api/BE13-LOCAL.md). Hosted Polar verification requires credentials/product configuration and remains separate; never silently replace a real payment with local success. Stop after BE-13 before INT-10 / BE-14.


INT-09 local acceptance is complete: backend `602be1b` and frontend `2726ca4` are merged into development (`6537f5c`). Combined Prisma generation/API build/Studio production build and the billing production browser journey passed (1 test, 18.8 seconds). Backend evidence: 89 service tests, final 12 payment-focused checks, 20-migration rollback rehearsal; UI evidence: three existing billing regressions. Hosted Polar configuration and live verification remain pending. Stop here: BE-14 / INT-10 has not started; owner handles pushes.


### INT-10 / BE-14 local platform administration

Owner-authorized administration connects existing UI-14 through the authenticated same-origin BFF to MFA-verified, time-bounded support scopes. Reuse PostgreSQL RLS/capabilities, Redis limits, existing queues and premium UI controls. Scoped inspection/suspension/restore, system template publication, AI token usage/estimated costs, queue failures and system health are implemented with durable audit and no tenant impersonation. Subscription inspection remains read-only. Full local backend regressions (96), final focused checks (11), API build and 22-migration rollback passed. Final combined browser/build evidence follows after verification. Existing hosted/manual deferrals remain pending. Stop after BE-14; INT-11 / BE-15 has not started.


INT-10 local acceptance is complete: backend `ba00963` and frontend `1f134d2` merged into development (`16912a3`); merged Prisma generation, API/Studio production builds and the signed-auth admin browser journey passed (1 test, 16.2 seconds). Root checklist records 96 backend regressions, 11 focused checks, 3 admin UI regressions and 22-migration rollback evidence. Local API/worker restored. Existing hosted/manual deferrals remain pending. Stop here: INT-11 / BE-15 is not started. Owner handles pushes.


### INT-11 / BE-15 local release verification

The owner authorized local BE-15 only, with hosted checks pending and no main merge/deployment. Reused existing real-service and signed-auth browser suites; closed owner publication/BFF and public share/embed/secure-review gaps, fixed Supabase key-header compatibility, removed the unbounded process-local submission bucket and recorded actual query/latency/runtime-size evidence. Backend final run passed 99 service cases plus all 3 isolated performance cases. Local dump/restore and migration rollback passed; dependency/history-secret checks are recorded in the release record. Final frontend and combined development acceptance follow below when complete. Remote CI and hosted release approval are not claimed.


BE-15 / INT-11 local acceptance is complete: backend `9858a12` and frontend `e9be1f5` merged into development (`6cc4f1a`). Merged API/Studio production builds, standalone runtime budget (4912 gzip bytes) and the real owner/customer browser journey passed (1 test, 17.8 seconds). Full evidence and remaining hosted/remote CI/manual gates are recorded in docs/releases/BE15-LOCAL.md. No main merge, push or deployment.
