# BE-13 — local billing and Polar handoff

The owner approved Polar.sh, a provider-neutral local sandbox, env-configurable reasonable prices, mandatory tier restrictions and rate limits. BE-14 is not started. No real payment, hosted provisioning or push is authorized by this handoff.

## Screens and commands

Open `/billing?workspace=<UUID>` from the connected dashboard. Only an active workspace owner can manage billing. Existing premium comparison, consent dialogs, payment recovery and invoice screens are reused. `/billing/local?workspace=<UUID>&session=<UUID>` is an explicitly labelled local checkout/portal; it never collects card details or money. Successful/failed payment, cancellation, resume, scheduled downgrade and simulated period advance go through signed events and durable server state. Returning from checkout alone never unlocks a plan.

From `apps/api`: apply migrations, generate Prisma, run `pnpm billing:setup-local`, `pnpm db:provision-local`, then build/start the existing API. This creates/preserves an ignored local signing key and seeds the catalogue in the isolated loopback database. `pnpm billing:configure` applies env catalogue changes explicitly. Production configuration requires the operator's `BILLING_CATALOG_APPROVED=true` and a migration connection; do not run it against a hosted database until deployment is authorized. No package installation or new service is needed.

## Configuration

`BILLING_PROVIDER=local` is development-only. `BILLING_PROVIDER=polar` selects the hosted adapter and requires `POLAR_ACCESS_TOKEN`; `POLAR_ENVIRONMENT` selects sandbox/production. Missing configuration returns unavailable, rather than falling back to fake success. Do not copy local sandbox subscriptions or fixture catalogues into production; switching an already verified subscription between environments is rejected.

Set `POLAR_PRODUCT_IDS` to a JSON map with a distinct product UUID for each supported paid plan/interval, for example `creator_monthly`, `creator_yearly`, `business_monthly`, `business_yearly`, `agency_monthly`, `agency_yearly`, `white_label_monthly`, `white_label_yearly`. Create matching fixed recurring Polar products in the appropriate Polar environment. The adapter reads the product and rejects mismatched catalogue amount/currency/interval before creating checkout. Set `STUDIO_ORIGIN` to the canonical HTTPS origin in production. Return paths and provider redirect hosts are constrained.

`BILLING_PRICES_JSON` supplies integer minor-unit monthly/yearly amounts; `BILLING_LOCAL_PRICES_JSON` / `BILLING_LIVE_PRICES_JSON` optionally override the shared values. `BILLING_CURRENCY` defaults to USD. Defaults: Creator 900/9000, Business 2900/29000, Agency 6900/69000, White-label 12900/129000; Free is zero. These are app configuration values, not permission to change hosted product prices automatically.

`BILLING_LIMITS_JSON`, optionally overridden by `BILLING_LOCAL_LIMITS_JSON` / `BILLING_LIVE_LIMITS_JSON`, configures complete validated limit objects. Allowed keys are widgets, published, aiCredits, leads, seats and brandingRemoval. Month-based AI/leads reset at UTC calendar boundaries, including annual subscribers. Memberships plus unexpired pending invitations consume seats; accepting the matching invitation does not consume an extra seat.

| Plan | Saved tools | Published | AI/month | Leads/month | Seats | Remove branding |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Free | 10 | 1 | 10 | 100 | 5 | No |
| Creator | 50 | 10 | 100 | 1,000 | 5 | Yes |
| Business | 200 | 50 | 500 | 10,000 | 15 | Yes |
| Agency | 1,000 | 250 | 2,000 | 100,000 | 30 | Yes |
| White-label | 2,500 | 1,000 | 5,000 | 250,000 | 50 | Yes |

All defaults remain bounded. Configuration may explicitly use null for supported unlimited metrics, while request/resource limits still apply. Plan feature labels are generated from the configured limits so UI claims stay synchronized.

## Webhooks, failures and idempotency

Configure Polar's endpoint at `/api/v1/webhooks/billing/polar`, API version `2026-10`. Subscribe to relevant subscription lifecycle events and order events with a subscription reference. Store `POLAR_WEBHOOK_SECRET` on the backend only; `POLAR_WEBHOOK_SECRET_PREVIOUS` supports a bounded rotation overlap. Raw requests are limited to 64 KB. Verification binds `webhook-id`, `webhook-timestamp` and exact raw bytes, with a five-minute tolerance. Provider state is fetched using the configured server token and mapped to the workspace through Polar's server-owned external customer identity. Event payload status never grants a tier.

`/api/v1/webhooks/billing/local` uses the separate ignored `BILLING_WEBHOOK_SECRET`, strict local mode, signed raw bytes and the same receipt/reconciliation logic. No unsigned public endpoint can promote a subscription. Same provider/event/bytes replay safely; reused IDs with different bytes conflict. Older deliveries fetch current provider state and cannot roll back a newer version. Paid access requires verified, unexpired state; failed initial payments remain unpaid, while existing paid renewals may use the configured grace window. `BILLING_GRACE_DAYS` defaults to three for Polar.

Billing session creation requires UUID Idempotency-Key and If-Match. Requests bind actor/action/plan/interval/revision and are reauthorized before replay. Only opaque provider checkout references are stored; capability URLs are obtained again after authorization. An uncertain hosted POST is marked uncertain and is not blindly repeated with the same key. Missing credentials, invalid provider JSON, timeouts and 5xx do not grant access or trigger a local payment fallback. Resolve uncertain hosted operations with the provider before trying another payment. Hosted Customer Portal remains the authority for actual cancellation, payment updates and plan changes.

Existing Redis guard enforces 10 billing actions/minute/IP, 120 webhook deliveries/minute/IP, and the existing general limits. Safe 429 responses include Retry-After; limiter failures fail closed. Local production-browser fixtures disable the limiter only in their explicitly guarded test server; the dedicated real Redis test verifies the actual billing limit. Normal local/production configuration keeps limiting enabled.

## Entitlements and data governance

PostgreSQL quota triggers serialize allocations per workspace. Creation, onboarding, duplication, restore, publication, AI reservation, public leads and team invitation/acceptance share authoritative limits. Idempotent lead replay does not spend another unit. Existing current-month leads are backfilled into counters without modifying customer records. AI failures release reserved credit through the existing authoring workflow. Dashboard usage reads the same entitlement source. Expiry/downgrade never deletes drafts; over-quota workspaces can review existing data and must reduce usage or upgrade before allocating more capacity.

Branding removal is checked before publishing and reapplied to public presentation when paid access ends. Stored rule versions/prices/checksums remain unchanged. Owner-facing quota responses direct users to billing; public customer responses do not disclose plan/account internals.

Workspace export includes scoped billing records and local source data without signing keys. Deletion rejects an active uncancelled subscription or unresolved hosted checkout. Confirmed cleanup includes new billing child tables, with minimal webhook receipts detached from the removed tenant. Hosted financial retention, actual provider cleanup and jurisdictional obligations need live release verification; no destructive retention policy was added.

## Verification and rollback

Risk-based checks cover cross-tenant/owner denial, no entitlement from redirect or failed initial payment, double-click/idempotency/replay, signed-byte tampering and expiry, stale/provider-out-of-order events, cancellation/resume/dunning/recovery, draft preservation, atomic caps, real leads/AI/seats, product-price mismatch, explicit provider outages and real Redis 429. Polar transport is tested through an isolated loopback HTTP fixture using actual signature and reconciliation code. Browser verification uses signed local auth, real NestJS/PostgreSQL, checkout/portal screens, invoices, scheduled downgrade and responsive layout. Existing billing UI regressions are retained.

Migrations 0016–0020 add billing tables/policies/quota triggers, monotonic provider versions, UTC usage backfill and billing-aware deletion. The full chain is rehearsed transactionally on an empty isolated rollback database. After use, prefer rolling application code back while retaining the additive schema and pausing billing writes; do not drop receipts or invoice records as a rollback shortcut. Hosted restore/release verification remains BE-15.

Final actual evidence and branch closure are recorded in BACKEND-CHECKLIST.md and API-INTEGRATION-PLAN.md. Hosted Polar sandbox/live credentials, merchant setup, real settlement/tax, production webhook reachability, and existing Supabase live checks remain pending. Do not start BE-14 automatically.


### Source acceptance evidence

The complete local suite passed 89 tests across 23 files with real PostgreSQL/Redis (143.20 seconds). The final payment-focused suite passed all 12 cases after the one-pending-hosted-checkout guard. No test assertions were removed or timeouts increased; service-test concurrency is bounded to two workers after a resource-contended run timed out. API and Studio lint/types/build passed. The entire 20-migration chain applied and rolled back on the isolated empty rollback database. The signed-auth production browser billing journey and all three existing billing UI regression tests passed. Combined development verification and final branch references follow in the root checklists.
