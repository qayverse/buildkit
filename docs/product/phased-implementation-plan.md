# Phased implementation plan

Status as of 2026-12-18. Planning only. The approved stack is [ADR-008](../architecture/decisions/ADR-008-approved-core-stack.md). Detailed architecture proposals and numerical budgets still need implementation-time validation. This plan does not authorize coding, package installation, migrations or deployment.

The [complete gap audit](implementation-gap-audit.md) inventories every stated product capability and current evidence. This plan is the proposed delivery sequence for that inventory. A stage is not complete because its design document exists.

## Delivery approach

Start UI and UX with one clear journey. Write its task flow, screen states, content, responsive behavior and testable acceptance criteria before coding. Implement that journey through its necessary backend and data path, then expand. A complete frontend built against invented responses would leave calculation, permissions, persistence and publishing behavior unverified. Use temporary design prototypes only for evaluating interaction. Do not present them as completed product features.

The first representative journey is a business owner creating a printing quotation from a template. The owner enters paper and size rates, tests a customer order, reviews the exact price, approves a version and publishes it. This exercises the shared schema, deterministic calculation, sample preview and publication without requiring AI or document import. The initial rates and cases are synthetic. The first commercial industry and template remain a business decision.

| Stage | Work and boundary | Reviewable exit |
| --- | --- | --- |
| 1. UI and UX blueprint | Research the first journey using [public references](../design/public-reference-research.md). Define information architecture, task flow, wireframes, content, component states, responsive and keyboard behavior. Review with representative business users if available. | One approved journey map, annotated screens, accessible state inventory and measurable acceptance criteria. No application code. |
| 2. Engineering foundation | Verify exact approved dependency versions and integration compatibility. Set up pnpm/Turborepo, Next.js, NestJS, Prisma/Supabase, shared contracts, lint/types/tests and CI. Establish tenant identity and permissions before private data. | Reproducible checks and a real cross-tenant denial test. No extra services or packages without an actual consumer. |
| 3. First end-to-end slice | Build the printing template, business profile facts, guided setup with save/resume, restricted rules, same renderer in sample mode, draft revision handling, exact-version approval and public quotation. Include the minimum NestJS routes and PostgreSQL records required by this path. | A user can create, resume, test, approve, publish and submit a server-recalculated quotation. Sample mode writes no production leads or analytics. Independent numerical and tenant tests pass. |
| 4. P0 breadth | Complete FR-14 recommendation and FR-18 adaptive onboarding; add manual editing, then only the commercially chosen MVP templates using the same schema, renderer and rules engine. | Each template has a reviewed full TemplateVersion, independent examples, failure states and end-to-end tests. Manual and guided routes produce the same validated draft. |
| 5. Distribution and growth | Add secure preview links, public URL/embed/QR journeys, lead capture/qualification, WhatsApp inquiries and essential analytics as separate thin slices. | Revocation and public-data boundaries pass; embedded/mobile behavior works; consent, lead access, notification failure and event deduplication are tested. |
| 6. Document and AI authoring | Add PDF/Excel/CSV/menu/catalogue/rate-card ingestion with human rate review. Add controlled natural-language create/edit after manual authoring is proven. | Hostile-file and provider-failure tests pass; extracted facts require human confirmation; AI changes only a reviewed draft and cannot publish. |
| 7. P1 expansion | Add FR-17 client approval, FR-19 add-on recommendations, FR-20 rate-card change detection and FR-21 multilingual widget rendering. | Client approval binds a checksum, rate changes never alter live approved pricing, and canonical results match across locales. |
| 8. Commercial and launch readiness | Complete subscription/entitlement journeys, minimum platform administration, backups/restores, privacy handling, operations, accessibility, load/performance budgets and incident ownership in representative environments. | Signed billing webhooks and entitlement transitions, admin audit, recovery rehearsal and actual release evidence pass; unresolved blockers are explicit. |

Each stage is a delivery checkpoint, not a promised duration. Order within a stage follows dependencies and customer value. If the first slice reveals a better template, change the example by a reviewed decision and keep the shared contracts.

## Slice-level implementation sequence

1. **Design and scope:** select buyer/industry, first template, reviewer and success measures. Map owner setup and customer quotation journeys, including responsive, error, keyboard and RTL states. Approve one slice's acceptance criteria.
2. **Foundation:** pin approved stack versions and create only required workspace packages. Implement identity verification, membership, tenant context/RLS, shared contract validation, database migrations, CI and two-tenant denial tests before private feature data.
3. **Deterministic core:** implement the minimum typed rule subset, decimal policy, versioned schema and shared renderer needed for printing. Use independent business-approved fixtures, property/boundary tests and browser/server parity checks.
4. **Owner authoring:** implement profile, guided discovery, save/resume, template creation, draft editing, validation, sample mode and conflict handling as a single usable owner journey.
5. **Publication/customer path:** freeze version, require business approval, publish an allowlisted projection, evaluate and submit a quotation with server recalculation and idempotency, then support unpublish/rollback. Prove concurrent publish and stale-price behavior.
6. **Additional creation and distribution:** complete manual creation and recommendation, add selected templates one by one, then secure previews, embed and QR. Test each through a real customer path and tenant/security boundary.
7. **Growth and assisted authoring:** add lead inbox/qualification and analytics with consent and retention; add WhatsApp at the chosen integration depth. Introduce document extraction and AI separately, keeping live evaluation independent of both.
8. **Expansion and commercial release:** deliver the four P1 features, billing/entitlements and minimal admin. Complete provider failure, accessibility, performance, restore, operations and security gates for release.

Each slice closes UI, API, persistence, validation, authorization, tests, telemetry and docs when applicable. A slice may defer a layer only when it truly has no consumer. No mock-only feature is considered complete. Keep one source of truth and avoid speculative service/package splits.

## Verification evidence required per slice

| Gate | Minimum evidence |
| --- | --- |
| Journey and acceptance | Task flow, screen states and real end-to-end happy, invalid, empty, loading, stale and failure paths |
| Contract/data | Request/response and migration checks, rollback plan, real database tests where persistence exists |
| Trust | Current membership and role checks, foreign-tenant denial, public projection, consent and sensitive-data handling |
| Calculation | Independently approved fixtures, boundary/property checks, server authority and version replay where pricing exists |
| Experience | Keyboard/screen-reader review, mobile/RTL checks and browser coverage appropriate to the slice |
| Reliability | Duplicate/concurrent requests, cancellation/retry and partial failure for the resources the slice uses |
| Operations | Actual CI output, scans, measured relevant budgets, telemetry and recovery evidence; record blocked gates as blocked |

The [test matrix](../testing/test-matrix.md) gives shared cases; add feature-specific requirement IDs and fixtures before declaring a slice complete. Do not weaken an applicable gate merely because the service or provider is difficult to test.

## First UI blueprint checklist

The goal-selection screen asks what the business wants customers to do, rather than asking them to choose a widget type. Template selection explains why a template fits. Guided setup asks for necessary prices, units, limits and exclusions in small groups. Save state and validation are visible. The sample customer mode uses the real renderer and deterministic rules, shows a test label, and has no live side effects. Approval displays the exact version and sample results. Publishing is a separate action with a clear outcome and rollback path. Design loading, empty, error, conflict, success, mobile, keyboard and RTL states for each applicable screen.

## Gates and open decisions

For every slice, record acceptance criteria, API and data impact, authorization, calculations, accessibility, regression cases, operational effects and actual checks under [Definition of Done](../engineering/definition-of-done.md). Measure [proposed budgets](../testing/performance-budgets.md) on representative workloads. Do not replace approved stack choices to simplify the plan.

Before the first implementation stage, resolve exact package and Supabase/Prisma compatibility, hosting regions and costs, the first customer segment and template, domain reviewer for pricing examples, and business data handling. Decide billing provider/eligible regions before paid release, and WhatsApp integration depth before its slice. These decisions affect configuration and test fixtures. They do not require building the entire backend before the first UI journey is understood.
