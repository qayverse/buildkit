# Security architecture

Status: proposed architecture; owner approval pending. Targets are not measured results.

## Assets and boundaries
Protect tenant rates/rules, source documents, leads, auth credentials, publication integrity and billing entitlements. Actors: owner/admin/editor/analyst, anonymous visitor, malicious tenant, compromised provider, support operator. Boundaries: browser/server, workspace/workspace, public/private projection, parser/host, provider/platform and application/DB administration. [System diagrams](../architecture/system-design.md) define routes across them.

[OWASP API Top 10 2023](https://api-security.owasp.org/editions/2023/en/0x11-t10/) informs API threat categories; [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) is the proposed verification baseline. Exact applicable ASVS release/control IDs must be pinned before implementation; category labels below are not a certification.

| Surface / asset | Abuse case | Required controls | Verification | Residual risk | Mapping |
| --- | --- | --- | --- | --- | --- |
| Authentication/session theft | Credential stuffing, fixation, stolen cookie | Supabase Auth with secure HttpOnly host-only Studio cookie, SameSite=Lax, CSRF and Origin checks. NestJS verifies the project access token and current membership. Require MFA for admins | Auth replay/CSRF/session expiry tests | Phishing remains possible | API2 |
| Object/tenant access | Foreign IDs, workspace spoofing, overbroad admin | Membership checks, composite FKs, FORCE RLS, support grants | Two-tenant all CRUD + pooled connection tests | Privileged DB compromise | API1/API3/API5 |
| Injection/XSS | SQL, HTML, unsafe config strings | Parameterized SQL, strict AST, plain text output, CSP | Payload fuzz and public bundle inspection | Parser/library vulnerabilities | ASVS validation |
| SSRF | Uploaded links, integration destinations | No parser egress; allowlist HTTPS, IP/DNS checks, bounded redirects | Cloud metadata/private IP/DNS rebinding tests | Allowed provider compromise | API7 |
| Malicious files | Macros, archive bombs, malformed PDFs | Quarantine, signature checks, scan, process limits, no formula execution | Bomb/macro/polyglot fixtures in isolated environment | Scanner zero-days | API4/API8 |
| Prompt injection | Document requests exfiltration/publication | Data-only extraction, no tool authority, deterministic proposal validation | Malicious instruction dataset | Incorrect but plausible extracted rates | ASVS input validation |
| Arbitrary code | Generated expression invokes JS/network | Typed operator allowlist; no eval, functions, shell or network | Unknown operator/prototype/depth fuzz | Engine implementation bugs | API8 |
| Public abuse/DoS | Evaluation loops, submissions, uploads | Static cost budgets, rate quotas, queue caps, backpressure | Worst-case load, cap and cancellation tests | Distributed attacks/inference | API4/API6 |
| Preview leakage | Token in logs/referrer/shared URL | Fragment exchange, hash storage, no-store, expiry/revocation | Revoke/expire and log inspection | Recipient screenshots | API2 |
| Calculation tampering | Client total or stale version accepted | Server recalculation, version/generation binding, idempotency | Alter totals/version/snapshot; duplicate races | Incorrect approved business rules | API3/API6 |
| Rate confidentiality | Secret tables in public artifacts | Allowlisted projection, transitive secrecy, server-only evaluation | Sentinel scan of bundle/JSON/error paths | Inference from valid queries | API3 |
| Customer data exposure | PII in logs/events/backups | Encryption, least privilege, retention, redaction | PII sentinel tests, export and deletion review | Authorized recipient misuse | API3 |
| Supply chain/secrets | Compromised package/action/image | Lockfiles, SBOM, provenance, pinned actions/images, secret scan | Advisory/license review, CI permissions test | Undisclosed vulnerabilities | API8/API10 |
| Webhooks/billing | Forged/replayed/out-of-order payment event | Raw signature, timestamp, event dedupe, authoritative reconciliation | Replay/out-of-order/provider outage | Provider account compromise | API6/API10 |
| Recovery | Stolen backup or failed restore | Encrypted independent backups, isolated credentials, drills | Restore to isolated environment, replay tombstones | Correlated provider failure | ASVS data protection |

## Control ownership and release handling
Identity owner verifies session/RBAC; Calculation owner verifies AST/budgets; Documents owner verifies sandbox/scan; Publishing owner verifies projections/approval; Platform owner verifies secrets, backups and deployment. Named accountable people must be assigned before production. Critical unresolved authorization, code execution or data disclosure findings block release. Record severity, reproduction, owner, mitigation, regression evidence and accepted residual risk; do not waive through a passing UI test.

Secrets live in provider secret manager with separate environment credentials and least privilege. Encrypt storage/DB transport and PII at rest; key rotation and access are audited. Cookies cannot span Studio and public runtime. Logs contain IDs/error codes, never tokens, raw uploads, prompts, lead payloads or private prices. Redact at source and collector. No absolute security claim is made.
