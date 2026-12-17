# Complete implementation gap audit

UI-02 update — Studio account routes now integrate Supabase and the NestJS session endpoint. Live verification is pending. Dashboard drafts remain local. See [verification and open gates](../../UI-CHECKLIST.md#ui-02--authentication-and-recovery).


Status: baseline audit from 2026-12-18, updated after the owner's explicit UI/UX implementation instruction. `apps/studio` now has account routes and dashboard and goal-selection design previews; no end-to-end product feature is complete. This audit separates documented intent from executable delivery. The [approved core stack](../architecture/decisions/ADR-008-approved-core-stack.md) remains binding; other detailed designs are proposals. The [delivery plan](phased-implementation-plan.md) sequences the gaps below.

## Evidence and status rules

Reviewed the [product vision](product-vision.md), [feature registry](feature-registry.md), [template catalogue](template-catalogue.md), [architecture review](../architecture/architecture-review.md), [API specification](../api/api-specification.md), [database design](../database/database-design.md), [test matrix](../testing/test-matrix.md), and repository inventory. The initial Studio UI preview exists. A separate contributor has added an `apps/api` foundation and reports local tests passing, but no live Supabase/PostgreSQL verification or UI/API integration exists. Detailed domain features, CI workflow, deployed environment and measured product results remain absent. Markdown API rows and examples are specifications, not working features. All capability rows below remain **unimplemented end to end**.

Planning states: **specified** means a dedicated proposed design exists; **partial** means intent or a contract exists but journey-level details are missing; **intent** means only product direction is recorded. These do not imply business approval or code readiness. P0/P1 below are existing [feature registry](feature-registry.md) commitments; other release placements are proposed and need owner review.

## Product capability coverage

| Capability | Planning state and evidence | Remaining definition before build | Proposed delivery slice |
| --- | --- | --- | --- |
| Workspace signup, membership and tenant isolation | Specified in [API](../api/api-specification.md), [data model](../database/database-design.md), [security](../security/supabase-security.md) | Role-by-role journeys, invitation/recovery UX, real RLS and revocation tests | Foundation, then every slice |
| Central business profile, FR-22 | Specified in [registry](feature-registry.md) and [schema](../architecture/universal-widget-schema.md) | Fact entry/review UX, provenance/override examples, acceptance fixtures | First quote slice, P0 |
| Industry onboarding, problem discovery, FR-18 | Specified in [discovery engine](../architecture/discovery-engine.md) | First industry's exact questions, branch copy, abandonment/error states | First quote slice, P0 |
| Template recommendation, FR-14 | Specified in [discovery engine](../architecture/discovery-engine.md) | Candidate set, scoring fixtures, explanation copy, no-match path | P0 breadth |
| Save/resume, FR-15 | Specified in [registry](feature-registry.md) and [API](../api/api-specification.md) | Resume UX, expiry and conflict resolution examples | First quote slice, P0 |
| Template catalogue and industry templates | Partial in [catalogue](template-catalogue.md), [engine](../architecture/template-engine.md) | Confirm first market; complete versioned template contract, domain-approved rates, examples, limits and rejection cases for each chosen template | Printing first; more P0 slices |
| Universal schema, deterministic rules and shared renderer | Specified in [schema](../architecture/universal-widget-schema.md), [rules](../architecture/rules-engine.md), [renderer](../architecture/rendering-engine.md) | Executable validators, supported grammar subset, golden fixtures, version migration policy | Foundation and first slice |
| Manual creation and editing | Partial in [renderer](../architecture/rendering-engine.md) and [API](../api/api-specification.md) | Field/rule editor journey, safe affordances, undo/checkpoint/conflict UX | P0 after first template |
| Real functional preview and sample customer mode, FR-16 | Specified in [preview](../architecture/preview-and-publishing.md) and [registry](feature-registry.md) | Screen-level states and side-effect verification | First quote slice, P0 |
| Separate secure preview links | Specified in [preview](../architecture/preview-and-publishing.md) and [API](../api/api-specification.md) | Invite/access UX, expiry/revoke behavior and abuse tests | Distribution slice |
| Business approval, versioning, publish and rollback | Specified in [preview](../architecture/preview-and-publishing.md), [API](../api/api-specification.md), [data model](../database/database-design.md) | Named approver, fixture sign-off and release UX | First quote slice |
| Public URL, embed and QR distribution | Partial in [preview](../architecture/preview-and-publishing.md) | Embed host/CSP contract, responsive container behavior, QR destination/version lifecycle, support copy | Distribution slice |
| Live quotations and customer submissions | Specified in [API](../api/api-specification.md) and [test matrix](../testing/test-matrix.md) | Consent text, retention, receipt/customer confirmation and abuse handling | First quote slice |
| Lead capture, qualification and inbox | Partial in [API](../api/api-specification.md) and [data model](../database/database-design.md) | Qualification rules, fields by template, consent, owner workflow/export/deletion | Growth slice |
| WhatsApp inquiries | Partial in [product vision](product-vision.md) and [integrations API](../api/api-specification.md) | Decide click-to-chat versus provider messaging, consent, destination validation and failure path | Growth slice after lead flow |
| Analytics | Partial in [API](../api/api-specification.md) and [data model](../database/database-design.md) | Event taxonomy, attribution, privacy/retention, dashboard decisions and metric acceptance | Growth slice |
| Document import: PDF, Excel, CSV, menus, catalogues and rate cards | Specified pipeline in [document processing](../architecture/document-processing.md); format-specific product UX partial | Review/correction journey, sample files per format, extraction accuracy thresholds and deletion | Document slice |
| Natural-language creation/editing and AI assistance | Specified safety boundary in [AI engine](../architecture/ai-engine.md) | Task-specific UX, prompt/model evaluation, provider cost and privacy decisions, human acceptance | AI slice after manual flow |
| Shareable client approval, FR-17 | Specified in [registry](feature-registry.md) and [preview](../architecture/preview-and-publishing.md) | Invite identity/consent copy, dispute and reapproval UX | P1 |
| Smart add-on recommendations, FR-19 | Partial in [registry](feature-registry.md) | Eligibility fixtures, transparency and decline path | P1 |
| Rate-card change detection, FR-20 | Specified in [document processing](../architecture/document-processing.md) and [registry](feature-registry.md) | Diff review UX, source mapping and false-positive cases | P1 after document/rates |
| Multilingual widget rendering, FR-21 | Specified contract in [registry](feature-registry.md) and [schema](../architecture/universal-widget-schema.md) | Translation ownership, complete strings, language switcher and locale QA | P1; RTL-ready foundation P0 |
| Subscription management and entitlements | Partial in [API](../api/api-specification.md) and [database](../database/database-design.md) | Provider/plan decision, pricing, taxes, upgrade/downgrade, dunning, cancellation and support cases | Commercial readiness |
| Platform administration | Partial in [API](../api/api-specification.md) and [security](../security/security-architecture.md) | Minimum admin actions, support access policy, audit and incident UX | Commercial readiness |
| Notifications, export and lifecycle communications | Partial in [API](../api/api-specification.md) and [operations](../operations/observability.md) | Exact triggers, templates, consent, retry/unsubscribe and data export scope | Add only with consuming journeys |

The [calculation pattern catalogue](calculation-pattern-catalogue.md) and [representative widget examples](../architecture/widget-examples.md) cover a broader target than the first release. Mortgage, tax, scientific/health, external-data and other domain-sensitive tools require separate domain review and fixtures. Do not treat catalogue examples as deliverable templates. No FR-01–FR-13 mapping exists; keep the owner-assigned FR-14–FR-22 IDs and assign any new IDs only after feature scope is approved.

## Cross-cutting gaps and decisions

| Area | Gap / concrete closure evidence |
| --- | --- |
| Product scope | Confirm primary buyer, first industry/template, release boundary, user interviews, success metrics and domain reviewer. Existing template order is a hypothesis. |
| UX | Complete first journey map, annotated responsive screens, content, keyboard/screen-reader/RTL states and user review. Public references exist; paid Mobbin research was unavailable. |
| Exact stack | Verify approved technologies' exact versions, peer compatibility, licenses, advisories, provider regions/plans and integration behavior before lockfile. Do not swap technologies without owner approval. |
| Executable contracts | Build shared schemas and generated OpenAPI; reconcile API, database, renderer and version evolution with contract tests. Current Markdown/JSON is not executable validation. |
| Security/privacy | Implement and test Supabase token verification, current membership, RLS, object ownership, public projection, rate limits, signed uploads, consent, deletion and audit. Decide jurisdictions and retention durations. |
| Numerical trust | Approve supported rule subset, currency/rounding semantics and independent business fixtures. Test browser/server parity and server-recalculated quotes. |
| Reliability | Exercise revision conflicts, duplicate submissions, concurrent publish, queue retry/cancel, provider outages, stale versions and backup restore. |
| Operations | Create actual CI, environments, secrets, telemetry, alerts, recovery runbooks and named owners. Measure budgets and restore targets; proposed numbers are not results. |
| Commercial | Select eligible billing provider/regions and plans; test signed webhooks and entitlement transitions before paid release. |
| Release evidence | Maintain requirement-to-test traceability for each delivered slice, including tenant denial, numerical fixtures, accessibility, responsive, load and rollback evidence. No application checks can pass yet. |

## Planning closure and next boundary

The architecture is broad enough to guide implementation, but feature-level acceptance criteria, market decisions and UX are incomplete. The [phased plan](phased-implementation-plan.md) now supplies delivery order, dependencies and verification gates. Before coding any slice, approve that slice's scope and its proposed detailed decisions; ADR-008 alone does not authorize implementation. Keep the design simple: one schema, one rules engine and renderer, one API and the approved queue; introduce routes, tables and packages with real consuming features.

