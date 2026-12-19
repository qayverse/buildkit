# End-to-end UI and UX implementation plan

Current owner-authorized development uses authenticated server workspaces and persisted data. See [onboarding/role acceptance](../releases/DEV-ONBOARDING-ACCESS.md) and [product-wide acceptance and open hosted/manual gates](../releases/DEV-PRODUCT-ACCEPTANCE.md). Original local-preview checkpoints below are historical and superseded.

Status: implementation sequence authorized by the owner on 2026-12-18. This document covers the known product scope in the [handoff](../product/project-handoff.md). It does not mark unbuilt journeys complete. Build one real vertical slice at a time under the [definition of done](../engineering/definition-of-done.md); avoid speculative screens, packages and services.

## Product experience goals

1. A business owner can identify the customer task, select a suitable starting template and create a working draft without writing code or a prompt.
2. The owner can enter and review business facts and rates, test the experience as a customer, understand errors and changes, and explicitly approve the exact version before publishing.
3. A customer can complete a fast, accessible, responsive widget and receive a server-verified result. Public and embedded rendering have the same semantics.
4. Owners can act on leads and usage, maintain rates and versions, and manage workspaces and commercial settings with clear permissions.
5. Optional document and AI assistance speeds authoring while keeping uncertainty and human review visible.

Measure task completion, time to first approved publication, correction/rework, calculation agreement and customer submission success. Baselines and targets require real sessions and instrumentation.

## Information architecture and navigation

| Surface                    | Primary destinations                                                                    | Boundary                                                                   |
| -------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Public marketing and entry | Product overview, example, sign in                                                      | No private business data                                                   |
| Studio workspace           | Overview, Create, Widgets, Leads, Analytics, Business profile, Settings                 | Current membership and role control every route and action                 |
| Creation flow              | Goal, recommended templates, guided questions, rates and rules, sample customer, review | Persistent revision and visible save/conflict status when backend exists   |
| Widget management          | Draft/editor, versions, preview links, approval, publish, distribution, submissions     | Exact version and permission shown at sensitive actions                    |
| Assistance                 | Import/review documents, AI proposal review, manual editor                              | Draft-only changes; uncertain data never silently publishes                |
| Customer runtime           | Public URL, secure preview, embed and quotation/lead submission                         | Lightweight, isolated public projection; preview has no production effects |
| Commercial/admin           | Plan and usage, billing, workspace members, platform admin                              | Separate owner/admin permissions and explicit audit                        |

Use a persistent Studio navigation rail on wide screens and a compact accessible menu on small screens. Keep creation progress as named steps, because branching questions make percentage progress misleading. Put business language before rule terminology. Show advanced configuration only when needed. Use one renderer for Studio preview and public runtime.

## Screen and journey inventory

| Journey                   | Screens / key actions                                                                                      | Required states and checks                                                              | Proposed slice                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------- |
| Entry and workspace       | Sign-in/provider recovery, workspace choice/create, invite and role management                             | Empty, expired session, invite invalid, permission denial, loading                      | Foundation                                   |
| First creation            | Goal selection, template explanation, adaptive questions, business profile/rate entry, review, saved draft | No-match, skipped question, validation, save conflict, resume, mobile/RTL               | First printing slice; FR-14/15/18/22 breadth |
| Editor and sample         | Field/rule editor, revision/history, sample customer preview, result explanation                           | Invalid rule, stale edit, incomplete setup, input errors, side-effect-free sample       | First slice and manual breadth; FR-16        |
| Approval and publishing   | Exact-version summary, numerical examples, business sign-off, publication receipt, unpublish/rollback      | Changed version, unauthorized approver, publish race, failure/retry                     | First slice                                  |
| Customer and distribution | Public widget, quotation/lead submission, secure preview invite, embed instructions, QR                    | Loading/empty/error/success, expired/revoked link, stale price, small host container    | First slice then distribution                |
| Growth                    | Lead inbox/detail/qualification, WhatsApp action, analytics overview/detail                                | No leads/events, PII permissions, consent, integration failure, chart table alternative | Growth                                       |
| Assisted creation         | Upload status, extraction/source review, rate-card diff; AI prompt and proposal diff                       | Hostile/unsupported file, uncertain values, quota/timeout, stale proposal, cancel       | Document/AI                                  |
| Expansion                 | Client approval, add-on offer, changed-rate review, language switch                                        | Revoked invite, declined add-on, reapproval, RTL and canonical-result parity            | FR-17/19/20/21                               |
| Commercial and platform   | Plan/usage, checkout/portal, cancellation, admin workspace/template controls                               | Provider outage, webhook delay, suspended account, audit/permission denial              | Commercial readiness                         |

Every applicable screen specifies focus order, labels, helper/error copy, keyboard use, 320px layout, 200% zoom, reduced motion, RTL direction and screen-reader status announcements. Never rely on color alone. Treat user-entered strings as untrusted. Design asynchronous loading, empty, error, conflict and success states with the happy path.

## Visual and component system

Use the [approved stack](../architecture/technology-stack.md): Next.js/React, Tailwind, shadcn/ui and Radix primitives where they earn their cost, Lucide icons, React Hook Form/Zod for forms, TanStack Query for server state, and Zustand only for shared transient editor state. Do not add all packages before their first consumer. Shared tokens: semantic surfaces/text/borders/actions/feedback/focus; 4/8/12/16/24/32 spacing; body/label/title/numeric type roles. Initial visual direction is calm, practical and editorial: readable type, restrained contrast, clear step hierarchy and focused data entry. Avoid decorative gradients, glass, excess cards and oversized headings. Brand colors and fonts remain reviewable choices, not approved company identity.

Build field shell, input, select, progress step, validation summary, save status, result block, version badge, approval summary, action confirmation, and empty/error/loading states only as actual screens need them. Keep a single component registry and shared runtime components. Audit contrast and keyboard behavior as each component lands.

## Delivery sequence and exit evidence

1. **Blueprint and UI foundation:** task flow and annotated wireframes for printing, tokens, type/layout, accessible auth entry, dashboard and goal/template screen. Review on desktop and narrow viewport. Local example content is for design evaluation only; it is not a completed product journey.
2. **First owner journey:** authenticated workspace, profile and printing template, guided facts/rates, save/resume, validation and sample customer preview backed by the actual schema, rules and persistence. Verify authoring and customer calculations against independent fixtures.
3. **First customer journey:** exact-version approval/publication, public quotation, server recalculation, submission and rollback. Verify two-tenant isolation, stale price and duplicate/concurrent submits.
4. **P0 breadth:** recommendation, adaptive branches, manual editing and approved additional templates, each through the same contracts and end-to-end test path.
5. **Distribution and growth:** secure preview, public URL/embed/QR, lead inbox/qualification, WhatsApp and analytics with privacy, consent and role checks.
6. **Assisted authoring:** document/rate review and bounded AI proposals with clear provenance, correction, cancellation and failure recovery.
7. **P1 and commercial:** client approval, add-ons, rate changes, multilingual rendering, billing and minimal administration.
8. **Release verification:** cross-browser, real device/narrow container, keyboard and screen-reader review, RTL, failure/load/restore, security and measured budgets. Resolve every mandatory gate before release.

For each slice, capture screen list, owner/customer tasks, acceptance criteria, API/data dependencies, authorization, accessibility, localization, negative/failure/concurrency cases and observed checks. Record what is implemented versus a design prototype. Update the [feature registry](../product/feature-registry.md), [gap audit](../product/implementation-gap-audit.md) and [project status](../product/project-status.md) as actual delivery occurs.

## First task flow and acceptance

Owner opens Create → states a customer goal → sees a printing quotation template with a reason for the match → enters business/rate facts with units and limits → tests a sample order → reviews the exact result and version → approves → publishes. Customer opens the public URL or embed → enters order inputs → receives a validated quote → optionally submits contact and consent. An owner can resume an unfinished setup and can unpublish or roll back an approved version.

The first implemented UI checkpoint is the sign-in design, Studio dashboard shell and goal/template selection experience. It must have semantic navigation, visible focus, responsive layout and clear purpose. Until the backend and deterministic engine are in place, these are explicitly design previews and cannot claim to authenticate, save, publish or collect leads. The owner rejected a marketing-first page; prioritize the product workspace.

## Historical handoff checkpoint

Read the [dashboard research](dashboard-research.md). The dashboard now supports local drafts, sample performance, search, filters, templates and settings. Both `/create` and `/onboarding` open the same resumable four-step flow. Drafts and profile changes stay in this browser. Avoid entering private information. Sample analytics are illustrative. The local tools implement example calculations for interface testing only.

Follow-up work includes live identity verification, profile integration, authenticated draft storage, the approved deterministic engine, real analytics and lead records, and confirmed plan entitlements. Test tenant isolation and concurrency against a real database before launch.
