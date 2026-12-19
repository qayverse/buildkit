# Service, identity and published-pricing incidents

Owner: designated incident lead; named on-call and escalation contacts must be assigned before release. Prerequisites: approved read-only monitoring access, release history and a safe test workspace. Status: written, not yet rehearsed against hosted services.

1. Declare scope and severity. Treat cross-tenant exposure, account takeover, data loss and incorrect live customer prices as urgent. Record start time, safe request IDs, impacted releases/workspaces and the lead; restrict evidence access.
2. Establish current impact using health endpoints, sanitized auth diagnostics, error rates, queue age and database/Redis availability. Preserve logs without tokens, customer payloads or signed links. Avoid unbounded polling or load on a failing service.
3. Contain only with authorization: suspend an affected publication, disable a compromised integration or roll back a compatible release. Preserve immutable pricing versions and audit trails. Do not edit historical approved configuration or bypass identity checks to restore availability.
4. Before rollback verify release/schema compatibility and identify writes/jobs that may already have completed. Never run destructive migrations, restore backups over live data or globally revoke sessions without explicit incident authority. Escalate uncertain partial writes for review.
5. Recover and verify: health, confirmed sign-in, workspace isolation, denied unauthorized access, saved draft persistence, approved publication and anonymous customer calculation. Verify queue recovery without duplicate side effects. A page loading alone is insufficient.
6. Communicate approved impact and recovery updates through assigned channels; do not speculate about customer exposure. The legal/privacy owner determines applicable notification duties and deadlines.
7. Close after monitoring stabilizes and named stakeholders accept verification. Record timeline, root cause, actual rollback/restore evidence, residual risk and assigned corrective actions. Rehearse in a provisioned test environment before marking this runbook operationally verified.

Safe abort: stop mutations if tenant scope, backup validity, revision or deployment identity is uncertain; retain evidence and escalate. Rehearsal date/results: pending. No recovery-time or recovery-point target is represented as measured.
