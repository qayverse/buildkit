# Phase 01 architecture review

The owner approved the stack in [ADR-008](decisions/ADR-008-approved-core-stack.md). This review proposes implementation boundaries only. At the time of this review no application changes were authorized; the owner later explicitly authorized initial implementation. See [project status](../product/project-status.md).

## Recommendation (updated by owner stack amendment)
A TypeScript modular monolith with Next.js Studio, a NestJS REST API, Supabase PostgreSQL/Prisma, isolated background workers and an independent public renderer. Use shared typed contracts, decimal AST evaluation, immutable business approval and public allowlisted projections. Template/manual/discovery/document/AI authoring all produce the same schema.

## Consistency review
| Invariant | Schema / engine | Persistence / API | Delivery / verification |
| --- | --- | --- | --- |
| Tenant isolation | ownership outside editable config | composite FKs, FORCE RLS, route TenantContext | no tenant authority from public inputs; TEN-01 |
| Approval exactness | canonical full checksum | immutable versions and approval checksum | locked generation swap; PUB-01 |
| Confidential pricing | transitive classification | server-only calculation repository | no private tables in public projection; SEC-01 |
| Reproducibility | pinned engine/config/snapshot hashes | quote stores input/result/version | no AI or network in evaluation; NUM-01 |
| Editing safety | revision-bound patches | If-Match, selected checkpoints | explicit conflict UI; EDIT-01 |
| Preview isolation | immutable test snapshot | hashed expiring revocable token | no production side effects; PRE-01 |
| At-least-once jobs | validated proposals | outbox, BullMQ, conditional completion | bounded retries/dead-letter; REC-01 |

Representative tools are expressible by shared composition: event/printing/shipping quotes use per-unit and lookup; configurators use constraints; quizzes use weighted rank; ROI uses arithmetic/comparison; multi-step quotes use flow graphs. Mortgage schedules, solar unit-aware sizing and eligibility governance are explicitly later-stage; unsupported operators block MVP publication. Example specifications are synthetic, not business-approved financial or engineering advice.

## Simplification decisions

| Area | Initial design | When to add complexity |
| --- | --- | --- |
| Identity | Supabase owns sessions and credentials. NestJS verifies identity and workspace access. | Additional identity flows need a specific customer requirement. |
| Scheduling | One BullMQ queue system. Postgres holds business status and the transactional outbox. | Separate worker pools if queue age or isolation measurements require them. |
| Editing | Revision checks on autosave, local undo and deliberate checkpoints. | Collaborative editing needs observed concurrent demand. |
| Runtime | One renderer and rules engine, separate public build, one NestJS domain API. | Extract a runtime service only if public traffic degrades Studio after quotas. |
| Authoring | One discovery graph and schema. Manual input works without AI. | Enable specialist operators after domain fixtures and review. |
| Packaging | Share contracts, engine, renderer and private server code. Keep single-use UI and adapters local. | Extract a package when consumers or security boundaries require it. |

Keep FR-14 through FR-22 in the [feature registry](../product/feature-registry.md). P0 covers recommendation, resumable setup, sample mode, adaptive onboarding, business profiles and internationalization foundations. P1 adds client sign-off, add-ons, rate-card change detection and multilingual rendering. The full data model and endpoint catalogue describe the target scope. Introduce each table and route with its owning feature.

## Unresolved decisions and risks
- Exact dependency versions, licenses, vulnerabilities and peer compatibility require an approved install/test spike; official docs review is not runtime compatibility proof.
- Business entity/country, target market, data residency, payment eligibility, retention/legal obligations and named operational owners require owner input before procurement/launch.
- No market demand volume or completed marketplace sales were established; MVP ranking needs real customer interviews and sample rate cards.
- Mobbin paid-plan restriction prevented screen research; no visual references are fabricated. Detailed screen design deferred.
- Numeric semantics, domain fixtures, privacy projection, RLS pools and duplicate job delivery are high-risk implementation areas requiring independent tests.
- SLOs, bundle budgets, cost estimates and recovery targets are assumptions until measured.
- Documentation syntax/link checks do not verify security, performance, deployed behavior, generated OpenAPI or executable JSON Schema compatibility. Formal implementation validators and integration tests remain future work.

## Dependency-ordered implementation roadmap (requires new approval)
1. Approve ADRs and resolve business-region/payment/privacy constraints; pin and verify exact toolchain.
2. Establish contracts and strict validators plus engine golden/property tests before UI integration.
3. Implement identity, tenant repositories and two-tenant security tests.
4. Add template/discovery/manual drafts with concurrency and shared renderer.
5. Add immutable approval/publication, public projection and server-recalculated quotes.
6. Add isolated document extraction/rate review, then bounded AI proposals.
7. Add leads/analytics/billing, operational controls, load/restore/accessibility evidence and launch review.

## Review scope

The [phased implementation plan](../product/phased-implementation-plan.md) begins with a UI and UX blueprint, then one complete business-owner and customer journey. The [public reference note](../design/public-reference-research.md) records initial design evidence. Printing quotation is a proposed first template and requires business validation.

Reviewed the [document set](README.md) across research, product, architecture, API, database, design, security, testing and operations. Market evidence and synthetic examples retain their original limits. The owner amendment governs technology choices and the [performance budgets](../testing/performance-budgets.md) govern proposed targets. No runtime or load measurements exist. The roadmap requires separate authorization.
