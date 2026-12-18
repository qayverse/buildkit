# BE-11 local CRM and notifications

Run the existing local PostgreSQL and Redis setup, then `pnpm --filter @buildkit/api notifications:setup-local`. This preserves credentials in ignored `.env` and `.env.worker`. It creates only a restricted delivery login without ownership, superuser, role creation or BYPASSRLS privileges.

`pnpm --filter @buildkit/api build` compiles both API and worker. Start the API normally and run `pnpm --filter @buildkit/api notifications:start` in the separate worker process. Development defaults to email capture under `tmp/notification-mailbox`; no external email is sent. Production rejects capture delivery and requires Resend configuration. Keep the shared signing key private and configure HTTPS origins in production.

Run `pnpm --filter @buildkit/api test:services`. Real-service tests include the complete public quote-to-CRM path, two-tenant/analyst denial, stale updates, notes, CSV injection prevention, actual BullMQ failure/retry/capture, signed unsubscribe, restricted worker database access and permanent PII erasure. Existing runtime and dashboard regressions are included. Migration rollback is checked with `db:verify-rollback`.

Studio uses `/workspaces/leads?workspace=<uuid>`. API credentials remain in server-side cookies; the browser cannot select another notification recipient. Owner/admin roles control exports and erasure. Analysts receive aggregate metrics without customer names/contact details. Unsubscribe is a signed capability; the production forwarding route keeps its HTTPS guard. Local unsubscribe can run through the development server or directly against the tested local API.

Leads preserve financial totals after customer information is erased. Tracking stores opaque session hashes and coarse source/device categories, not customer answers, contact details or IP addresses. Reports support 1–90 days. No automatic physical analytics purge is implemented because its retention period has not been approved. Country attribution is unknown until a trusted upstream source is approved; no country is guessed from a client claim.

The outbox retains at most five attempted leases per delivery. Redis waiting intake is capped at 100 per dispatcher; two concurrent sends and retained completed/failed job limits are bounded. PostgreSQL remains authoritative for retries and expired leases. Deploy one dispatcher for the current local foundation; horizontal dispatch capacity and wider performance measurement remain future release/operations work.

No hosted email, Supabase or production-readiness claim is made by the local tests. The owner accepted the verified local BE-11 scope and postponed physical retention and trusted country ingress to the root [P1 backlog](../../FUTURE-WORK.md). BE-12 has not started.
