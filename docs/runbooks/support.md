# Account, workspace and pricing support

Owner: workspace support operator; a named operator and approved contact channel must be assigned before hosted release. Prerequisites: read-only deployment logs and authorized workspace access; use a separate approved test account. Status: procedure written; hosted rehearsal pending.

1. Record time/timezone, affected route, deployment identifier, safe request/reference ID and expected/actual behavior. Never request passwords, cookies, JWTs, email verification links or database credentials. Redact personal data from screenshots.
2. For account failures distinguish BK-AUTH-001 (configuration) from BK-AUTH-002 (identity/API verification). Check variable presence/scopes and URL shape without printing secrets. Verify provider/API availability. Do not bypass middleware or accept cookie presence as identity.
3. For email problems check current Studio origin and both exact callback allowlist URLs. Confirm link templates, delivery result and whether the latest link was used in its originating browser. Request a fresh email; never consume a customer link yourself. A recovery email alone is not evidence of a password mutation.
4. For missing records verify the account, workspace, role and saved revision using read-only endpoints. A 403/404 is not permission to bypass tenant checks. A 409 requires loading the latest saved revision and reviewing changes; never force overwrite.
5. For pricing record approved rate-card version, reviewed draft version, inputs/currency/rounding and current publication version. Reproduce using isolated customer tests. Confirmed library rates do not automatically change published prices. Escalate unexpected public totals to the incident procedure.
6. For 429 honor Retry-After. For outages use bounded retries and preserve saved data. For queued uploads inspect job status and worker health; never repeatedly requeue or share private download URLs.
7. Resolve only after a permitted test reproduces expected behavior and the user can continue. Record remediation, affected scope, verification and follow-up owner. Escalate suspected exposure, incorrect live prices, data loss or cross-tenant access immediately.

Stop: do not modify production records, impersonate users, rotate secrets, issue refunds or deploy without the relevant explicit authorization. Rollback/escalation: [incident procedure](incident.md). Rehearsal evidence: pending hosted test environment and named operator; no operational SLA claimed.
