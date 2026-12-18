# ADR-009 — Polar billing with an explicit local sandbox

Status: accepted by the product owner during BE-13. This extends ADR-008; other approved technologies remain unchanged.

## Decision

Polar.sh is the hosted payment provider. NestJS owns plans, entitlement evaluation, billing authorization, durable operations/receipts and verified subscription state. The existing PostgreSQL/Prisma/Redis foundation remains authoritative; no new service or UI framework is introduced.

Use a small server-only REST adapter pinned to Polar API `2026-10`, bounded requests and strict typed response validation. Checkout accepts only configured product IDs and checks fixed recurring product amount/currency/interval against the configured catalogue. The browser never supplies a charge amount, customer reference or authoritative subscription status. Customer Portal handles real payment methods and subscription changes. No SDK dependency is required for the small transport surface.

Verify the raw Standard Webhooks bytes, event identifier, timestamp and HMAC before parsing actions. Support current and previous endpoint secrets for controlled rotation. Fetch the current subscription from Polar instead of trusting delivery order or checkout redirects. Deduplicate provider event IDs, bind receipts to payload hashes and apply monotonically newer provider state transactionally. Unknown events never grant access.

Development selects `BILLING_PROVIDER=local` explicitly and uses provider-neutral test sessions plus signed local events through the same reconciliation path. Local and hosted state are isolated. A missing credential, provider outage, bad signature or uncertain checkout returns an actionable error; it never silently simulates a successful real payment. Production rejects the local provider and fixture catalogues.

The owner authorized reasonable configurable default prices and mandatory plan restrictions/rate limits. Default monthly USD prices are Free / 9 / 29 / 69 / 129, with annual defaults equal to ten monthly payments. Shared env configuration can be overridden separately for local/production. Catalogue updates are explicit migration/operator actions; Polar product prices must match before checkout. All default tiers have bounded tools, publication, AI, lead and seat allowances.

## Consequences and limits

Existing drafts and published versions are preserved across downgrade. Effective access falls back to Free on expired/unpaid subscription state or expired payment grace. New allocations and premium branding removal remain server-controlled. Cancel active billing and resolve outstanding checkout creation before deleting a workspace.

Local transport and signed-event tests do not establish hosted credentials, tax, merchant eligibility, real card processing, settlement or live webhook reachability. Those remain release gates. No production payment is created during local verification. Stop after BE-13; BE-14 is outside this instruction.

References: [Polar checkout](https://polar.sh/docs/api-reference/2026-10/checkouts/create-checkout-session), [customer sessions](https://polar.sh/docs/api-reference/2026-10/customer-sessions/create-customer-session), [raw webhook verification](https://polar.sh/docs/integrate/webhooks/delivery), [API version pinning](https://polar.sh/docs/api-reference/versioning).
