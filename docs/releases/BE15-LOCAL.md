# BE-15 local acceptance plan

Owner authorized local integration/release verification only. Hosted verification remains deferred. Commit backend/frontend and merge into development; never merge main or deploy without a new owner instruction.

Reuse existing 96 backend tests and eight signed-auth connected Studio journeys. Close public share/embed gaps using a separate dependency-free customer runtime, server-authoritative calculation/submission, consent, stale-version handling, enforced frame policy and no private browser state. Fix new Supabase secret-key headers with an isolated HTTP fixture. Remove the unbounded process-local submission limiter in favor of the existing distributed guard. Preserve existing business contracts and old local UI journeys.

Acceptance: owner publish to anonymous customer calculation/consented submission and owner CRM receipt; invalid/unpublished links, idempotent retries, changed versions and denied tenants; axe/keyboard/mobile and RTL; bounded runtime gzip bytes and no AI/editor payloads. Run real PostgreSQL/Redis tests, numerical/parity/concurrency regressions, local isolated backup/restore, dependency/secret checks and per-endpoint latency/query measurements. Add a pinned no-secret CI workflow and run its equivalent locally. Remote CI execution, hosted auth/storage/email/Polar, production load/availability and manual screen-reader listening are pending, never reported as passed.

Initial baseline: 22 JWT/rules/tenant tests passed. Production dependency audit returned zero advisories across 452 production dependencies; this is point-in-time registry evidence, not a claim of absolute security. Previous BE-14 full baseline: 96 tests across 24 files. Proposed budgets remain targets until measured.

## Local verification preconditions and release boundaries

Run the real-service suite on the isolated loopback PostgreSQL/Redis fixture only. Pause the normal delivery worker while exercising retry/failure fixtures: it legitimately consumes the same local outbox and can otherwise complete a delivery before the fixture inspects its retry state. Stop only an identified owned process and restore it afterwards. Avoid concurrent production compilation/backup/load measurements while collecting timing evidence. Existing feature assertions/timeouts are retained.

The public widget is an independent server-rendered document plus dependency-free scripts; it does not hydrate Studio/React. Published fields/options are escaped, configuration is projected into display-only values, rules and private metadata are excluded from HTML, CSP uses per-response nonces and server-approved frame ancestors, and failed/unpublished links return honest HTTP errors. Calculation and final totals are authoritative on the server. Visibility evaluation can suppress analytics; the new customer UI opts out until explicitly enabled. Consented final submissions use a stable idempotency key and freeze the attempted payload after an uncertain response so a retry cannot silently submit changed details. Secure review uses the same pure evaluator without lead, billing, email or analytics writes.

Owner publishing now connects the existing UI to backend snapshot review/approval, explicit embed origins, publish/rollback/unpublish and expiring private review links. Save a builder checkpoint to include newer draft edits in an immutable version. BFF authorization/Origin/revision checks remain in place; publication responses are bound to the requested widget ID. Runtime share/CDN origins fall back to the configured Studio origin. New and legacy Supabase keys use a shared server-only header helper; actual hosted verification remains pending.

The initial history Gitleaks finding was verified as an empty BILLING_WEBHOOK_SECRET assignment in .env.example at commit 602be1b, followed by the variable name BILLING_CURRENCY. No key was present. The exact historical fingerprint is documented in .gitleaksignore; no broad key/path rule is disabled. A comment separates the empty setting from the next variable to avoid recurrence. The checksum-verified pinned Gitleaks 8.24.2 history recheck scanned 48 commits / approximately 2.64 MB and reported no leaks. The final staged backend and frontend secret scans also passed before committing.

The local dump/restore used PostgreSQL 17.9 tools: all 38 table row counts matched; 33 RLS-enabled tables were restored, context-free restricted access returned no workspaces and scoped owner access succeeded. Only the uniquely created scratch database was removed; the original local database was never dropped. The archive/evidence stays ignored under tmp, never in source control.

No BE-15 schema migration is introduced. The CI workflow uses pinned action SHAs, ephemeral local PostgreSQL/Redis fixtures, a locked install and production browser checks; it contains no hosted deployment or hosted-project credentials. Its remote green run cannot be claimed before the owner pushes. Hosted Supabase/Auth/Storage/Resend/Polar, hosted ingress, production-scale/load/availability, container image scanning and existing manual screen-reader checks remain outside this local sign-off. Main merge and all deployments remain owner-controlled.


## Final backend evidence

The final quiet full service run passed 99 tests across 25 files (255.26 seconds), with all three performance cases deliberately skipped by that suite and run separately: 3/3 passed (9.13 seconds). The isolated billing/CRM recheck also passed all 11 cases with original assertions/timeouts. Endpoint measurements are in BE15-PERFORMANCE.json. API lint, strict types, compilation and 22-migration rollback passed. First runtime gzip baseline is approximately 4.9 KB for both standalone scripts together against the proposed 150 KB cap; the committed frontend baseline/budget check protects future growth. Final frontend and merged branch evidence is recorded in the root checklist.


Frontend source acceptance passed all 9 connected journeys (2.0 minutes), then 9 targeted UI/security regressions (12.6 seconds). These include customer axe/mobile, lost-response idempotent retry, owner CRM, XSS/config validation/private metadata exclusion and RTL. Final standalone JS baseline: 4892 gzip bytes (level 9) across runtime and loader; this is an artifact measurement, not a claim of field cold-network performance. Source builds/lint/types passed. Staged Gitleaks scan reported no leaks. Combined development evidence follows in the root checklist.


## Combined development local acceptance

Backend `9858a12` and frontend `e9be1f5` are merged into development (`6cc4f1a`). Both merged production builds passed. The merged owner-to-anonymous-customer browser journey passed (1 test, 17.8 seconds), including publication, calculation, consent, uncertain-response retry, receipt/CRM and unpublication. Merged standalone JS measured 4912 gzip bytes (Windows checkout line endings), within the committed baseline growth guard and 150000-byte cap.

Local BE-15 acceptance is complete. Remote CI execution, hosted/provider verification, production load/availability and existing manual screen-reader checks remain pending. No main merge, push or deployment was performed. Unrelated concurrent working-tree changes were preserved outside these commits.
