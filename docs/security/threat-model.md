# Initial threat model

Status: Phase 01 proposed threat model. The baseline below is expanded by the [security architecture](security-architecture.md), which records assets, actors, trust boundaries, abuse cases, controls, verification, ownership and residual risks. No implementation controls have been verified.

Assets: business rules and pricing, tenant documents, customer leads, credentials, publication integrity and service availability.
Actors: workspace members, anonymous visitors, malicious tenants, compromised integrations and privileged operators.
Candidate boundaries: browser/server, tenant/tenant, authoring/publication, upload/parser, AI/configuration, platform/providers. Their implementation is pending.

| Threat | Required design response | Verification to plan |
| --- | --- | --- |
| Foreign tenant object access | Server tenant scoping and object authorization | Two-tenant read/write/list denial |
| Forged prices or unauthorized rule publication | Deterministic server verification and explicit business approval | Tampered request and publication tests |
| Document prompt injection or malicious upload | Untrusted extraction, validation and isolated bounded processing | Adversarial documents and resource limits |
| Arbitrary expression execution | Restricted validated rule model | Unsafe expressions, cycles, overflow and complexity tests |
| Public widget abuse or injection | Output safety, isolation and bounded requests | Script payload and abuse tests |
| Provider outage or duplicate operations | Timeouts, bounded retries and idempotency | Failure injection and concurrent requests |
| Secret or lead exposure | Least privilege, retention controls and redacted logs | Access/log review and secret scanning |

Concrete data flows are in [system design](../architecture/system-design.md); mitigation and residual-risk mapping is in [security architecture](security-architecture.md). Prioritize code execution, cross-tenant disclosure and forged publication as critical-impact/high-exposure threats; document processing and provider compromise as high-impact/medium-exposure; service exhaustion as high-exposure/availability impact. These qualitative ratings are design judgments, not incident statistics. Named owners and implementation evidence are required before release. No listed threat is considered mitigated merely because this document exists.
