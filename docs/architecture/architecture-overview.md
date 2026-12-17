# Architecture overview

Status: the core stack is approved by the owner amendment and ADR-008; detailed implementation decisions remain proposed. Phase 01 now supplies [recommendations and specifications](README.md); [the architecture review](architecture-review.md) records unresolved decisions. The original decision register below remains an approval checklist, not implemented services.

Established constraints: multi-tenant product; common versioned widget schema across authoring methods; deterministic published logic; explicit business approval for critical calculations; secure tenant boundaries; reusable contracts; accessible guided authoring.

## Decision boundaries

[ADR-008](decisions/ADR-008-approved-core-stack.md) fixes the stack. The [stack inventory](technology-stack.md) is authoritative. ADRs 001–004 and 006 propose detailed behavior within that choice.

| Area | Still open | Evidence required |
| --- | --- | --- |
| Runtime and build | Exact package versions and supported runtime | Peer ranges, maintenance, licenses, advisories and compatible build |
| Hosting | Region, plans, pool size, Redis durability and cost | Cross-provider latency, quotas, failover and restore tests |
| Authorization | Session freshness, database roles, pool mode | Two-tenant verification using actual Prisma connections |
| Publication | Hash format, supported versions, client review retention | Replay, disclosure and concurrency fixtures |
| Product and integrations | Launch industries, billing eligibility, provider data handling | Business interviews, jurisdiction and contract review |

For each decision, prepare alternatives and tradeoffs using the [ADR template](decisions/ADR-000-template.md). Statuses: proposed, accepted, rejected, superseded. Only the project owner's explicit approval moves a proposal to accepted; record date and approval evidence. This register itself approves no implementation.
