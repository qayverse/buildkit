# BuildKit Studio UI delivery checklist

This standalone root tracker covers the 15 UI phases. Marketing is outside scope. A checked item means the phase-specific behavior has implementation and verification evidence. Open boxes include work in progress, blocked work and previews. A working local component only earns component credit in UI-01. Each consuming feature needs separate integration evidence.

Owner priorities remain P0 for FR-14, FR-15, FR-16, FR-18 and FR-22 and P1 for FR-17, FR-19, FR-20 and FR-21. Phase order groups related work. Additional ideas such as favorites, bulk actions and command search are tracked separately from MVP commitments. Retain the approved stack and avoid duplicating shared controls.

For every phase check desktop and mobile, keyboard and focus, RTL readiness, validation, loading, empty, success, error, retry and applicable permission, expiry, conflict and cancellation states. Run format, lint, types, build, relevant unit, integration, browser and regression tests. Verify security, performance, resource cleanup, data contracts and rollback where applicable. Record actual results and blockers before closing a phase. Cross-phase dependencies stay open until integrated.

## UI-01 · Shared design system

Reuse controls in Studio. Verify keyboard, narrow screens, errors, focus restoration and every existing consumer.

- [x] Brand identity
- [x] Typography scale
- [x] Semantic color and spacing tokens
- [x] Button variants
- [x] Reusable input fields
- [x] Shared dropdown
- [x] Searchable combobox
- [x] Date range picker
- [x] Modal and drawer
- [x] Confirmation dialog
- [x] Toast feedback
- [x] Skeleton loader
- [x] Empty states
- [x] Error and retry states
- [x] Data table
- [x] Pagination
- [x] Tooltips
- [x] File uploader control
- [x] Command palette
- [x] Responsive navigation
- [ ] Accessibility verification
- [ ] Phase verification and handoff

### UI-01 evidence and remaining review

- Interactive library at /ui-kit. Dashboard uses the table, search palette, drawer, delete confirmation, toast and feedback states. Date range and document selection are isolated component examples. Upload transport and processing belong to UI-08.
- Passed Prettier, Studio lint, typecheck and production build. Run `pnpm build:studio` then `pnpm --filter studio exec playwright test` with Playwright Chromium available. Local verification used installed Chrome with STUDIO_BROWSER set to chrome.
- Eight tests per browser passed in Chrome, Firefox and WebKit in [the Studio suite](apps/studio/tests/ui-01.spec.ts). Four initial page states passed axe and overflow checks at 1440, 390 and 320 px. Separately verified tooltip dismissal and three command palette focus returns. A local Chrome dashboard session recorded 189,361 encoded bytes for resource URLs containing .js, including possible prefetch. After RTL fixes three fresh Chrome loads measured 189,411 bytes each (+50 bytes). RTL checks cover rail layout, dropdown direction, Escape focus and four routes at 360 px.
- Manual Narrator listening is deferred by the owner. Check Quantity, both date fields, errors and Display on /ui-kit before closing accessibility and handoff. No remote calls, identity permissions or migrations were introduced by these controls. Review those gates with the owning integrations. No release approval is implied.

## UI-02 · Authentication and recovery

Verify Supabase identity through the API, including disabled accounts, expiry, invalid links and revoked access.

- [ ] Sign in
- [ ] Sign up
- [ ] Google authentication
- [ ] Forgot password
- [ ] Reset password
- [ ] Email verification
- [ ] Session management and refresh
- [ ] Logout
- [ ] Account recovery
- [ ] Phase verification and handoff

### UI-02 implementation and evidence

The boxes above require live provider verification. The following local checks cover the Studio implementation.

- [x] Email sign-in, sign-up, verification code entry, recovery and password update wired to the Supabase SDK. Invalid credentials and codes stay on the form.
- [x] Google PKCE start, code exchange and cancellation with fixed return paths.
- [x] HttpOnly cookie handling, near-expiry refresh, session reload, sign-out, revoked access, anonymous rejection, malformed inputs and cross-origin rejection.
- [x] All 12 [authentication tests](apps/studio/tests/auth.integration.ts) passed in each of Chrome, WebKit and Firefox (36 runs) with loopback provider and API fixtures. Covered PKCE challenge verification, resend limits, expired and reused codes, duplicate submissions, API outage and retry, mismatched identity, concurrent session requests, keyboard, RTL and axe across five forms at 320 px. Separately, all 16 API tests passed covering JWT, tenant isolation and validation. Prisma client generation and schema validation passed. These runs do not exercise hosted identity or a live database.
- [x] Verified preview without credentials in all three browsers across six routes at 320 px, disabled inputs, 503 response and dashboard navigation. Studio and API builds, lint, types and changed-file formatting passed.
- [ ] Configure a test project per [Studio setup](apps/studio/README.md#ui-02-account-access). Verify delivery, resend, code expiry and reuse, real Google consent, concurrent refresh, provider limits, disabled profiles, tenant isolation and revocation against NestJS and PostgreSQL. Hosted testing deferred by the owner.
- [x] Production and full pnpm audits reported no known vulnerabilities. API uses Zod 4.6.7. Prisma 6.19.3 config overrides select deepmerge-ts 8.0.0 and Effect 3.22.1. Remove scoped overrides when upstream includes fixes. Updated Vitest to 4.1.12 and aligned lint tooling with Zod 4.6.7. No advisory was suppressed.
- [ ] Review release controls and complete accessibility handoff. Local example drafts are independent of accounts and authenticated persistence belongs to subsequent phases.

## UI-03 · Business onboarding

Complete multiple industries, backtrack, refresh, resume across devices and resolve stale writes. Reuse UI-08 ingestion.

- [x] Welcome experience
- [x] Business information
- [x] Industry selection
- [x] Business objectives
- [x] Industry-specific adaptive questionnaires (FR-18)
- [x] Smart template recommendations (FR-14)
- [x] Business branding
- [x] Currency, country and timezone
- [x] Rate-card upload entry and review
- [x] Save and resume setup (FR-15)
- [x] Completion and dashboard handoff
- [x] Local phase verification and draft handoff

### UI-03 delivery evidence

- [x] Five onboarding tests each in Chrome, Firefox and WebKit including all 28 industry and goal pairs in rule tests, CSV rejection, recovery, concurrent tabs and a 320px RTL keyboard journey with axe checks. Chrome also passed eight UI regressions and thirteen authentication and proxy checks.
- [x] Studio production build, types, lint and production dependency audit. The separate local API checkout passed 20 tests. One local sign-in to setup run transferred 221,456 encoded script bytes. This is a sample, not a performance budget verdict.
- [ ] Integrate BE-03 before shared deployment. Map the saved onboarding answers to runtime pricing before publishing.

- [x] Local NestJS exercise with signed test identities and in-memory Prisma. Created a workspace, resumed the solar setup in another browser context, checked cross-tenant rejection (404), stale writes (409), reloaded the latest answers and completed a workspace draft.
- [ ] Hosted Supabase and PostgreSQL checks deferred by the owner. Confirm real session expiry, migrations, isolation and device-to-device persistence before release.
- UI-08 owns private document storage and PDF/XLSX extraction. UI-03 handles manual rates and bounded CSV review.

## UI-04 · Dashboard and navigation

Check counts against authorized data, switch tenants, drill into metrics and complete first-use tasks.

Local NestJS verification covered switching from an empty workspace to a workspace with a saved draft. An unrelated identity received 404 and saw no draft. Reports count the latest update per setup, up to 20 records returned by BE-03. Date filters use UTC. Local examples never enter reporting. Visitor conversion and account billing remain unverified.

- [x] Dashboard layout
- [x] Sidebar navigation
- [x] Workspace switching via the authenticated directory
- [x] Performance cards
- [x] Interactive analytics charts
- [x] Date range dropdown
- [x] Custom date range
- [x] Recent tools
- [x] Quick actions
- [x] Recent activity feed
- [x] Notification center
- [x] Global search
- [x] Getting started checklist
- [x] Recent setup usage summary
- [ ] Subscription plan and entitlement limits require the billing service.
- [x] Personalized recommendations
- [x] Dashboard empty states
- [x] Local dashboard verification with Chrome and the BE-03 test API
- [ ] Release verification with hosted sessions, visitor analytics and billing data

## UI-05 · My Tools and template library

Verify persistence, permissions, filters and selection across pages, cancellation and recovery from partial failures.

- [x] Tools listing
- [x] Grid and list views
- [x] Tool search and status filters
- [x] Sorting and pagination
- [x] Tool detail page
- [x] Edit existing tool
- [x] Duplicate tool
- [x] Rename tool
- [x] Archive and restore
- [x] Delete confirmation
- [x] Bulk actions
- [x] Version history
- [ ] Individual tool analytics
- [ ] Publishing management
- [x] Template listing
- [x] Industry categories
- [x] Template search and advanced filters
- [x] Template details
- [x] Interactive template previews
- [x] Recommended templates
- [x] Saved and favorite templates
- [x] Template customization
- [x] Start from scratch
- [ ] Phase verification and handoff

Checked items cover device-local drafts and templates. Shared workspace lifecycle and permission verification depend on BE-05. Publishing and visitor analytics depend on BE-09 and BE-11. Local browser tests cover favorites, simulation, customization, bulk operations across pages, cancellation, editing and history.

## UI-06 · Visual widget builder

Verify the same versioned draft survives edits, conflicts and reload. Simulation produces no production side effects.

- [x] Visual workspace
- [x] Component library
- [x] Drag-and-drop with keyboard alternative
- [x] Field configuration
- [x] Multi-step forms
- [x] Results configuration
- [x] Theme and branding editor
- [x] Desktop, tablet and mobile previews
- [x] Live sample customer mode (FR-16)
- [x] Undo and redo
- [x] Autosave and recovery
- [x] Advanced settings
- [x] Local UI verification and handoff

Open My tools, select an active draft and choose Visual builder. Each edit saves a versioned document on the device. Undo and redo retain up to 40 edits during the current editing session. The quantity field drives the existing pricing calculation. Other fields collect sample responses. Device previews use the same form and calculations. Local Chrome tests verified reordering, undo/redo, two-step simulation, reload, missing drafts, stale tabs and unchanged storage after simulation. Shared workspace persistence and server evaluation belong to BE-06 and are deferred.

## UI-07 · Rules and pricing

Run independent golden and boundary fixtures, reject cycles, invalid types and unsafe expressions.

- [x] Conditional visibility
- [x] Formula builder
- [x] Pricing rules editor
- [x] Decision logic builder
- [x] Lookup tables and matrices
- [x] Validation rules
- [x] Deterministic local decimal evaluation
- [ ] Server agreement deferred with API integration
- [x] Local phase verification and handoff

The formula editor configures quantity × unit rate + fixed fee. It supports bounded non-negative two-decimal values with half-up cent rounding. Conditional price rows use first-match precedence and one or two equality conditions. Decision rules return one of two labels. Visibility rules reject cycles, duplicate targets, quantity hiding and later-step dependencies. Builder edits preserve rule references. Rules are saved on the device and run in both builder and tool-detail simulation. API integration and shared persistence are deferred by the owner.

UI-06 follow-up rejects malformed field entries and prevents builder changes that invalidate saved rule dependencies. Build, lint, UI-06 recovery and simulation regressions, and UI-07 decimal and saved-pricing journeys are the local gates.

## UI-08 · AI, documents and rates

Test hostile files, uncertain values, stale changes, cancellation, quotas and provider failures. Preserve published prices.

- [x] AI creation assistant UI
- [x] Natural-language editing request UI
- [x] AI clarification questions
- [x] Formula suggestion request UI
- [x] Generated configuration review
- [x] Accept and reject proposed changes
- [x] AI generation progress
- [x] Error and retry experience
- [ ] Live AI usage and credit limits
- [x] CSV upload, validation and review
- [ ] PDF and Excel extraction including menus and catalogues
- [x] File drag and drop
- [x] Processing progress
- [x] Extracted data review
- [x] Source comparison
- [x] Data correction
- [x] Rate-card library
- [x] Rate-card version history
- [x] Rate change detection (FR-20)
- [x] Approval and affected widgets review
- [x] Local UI verification and handoff
- [ ] Connected AI generation and document extraction verification

Open Workspace resources from the dashboard. CSV imports use the existing bounded parser and require explicit rate approval. Libraries retain up to 30 cards and 20 versions per card. Linking and updating eligible drafts is an atomic local workspace save, with stale-tab recovery from the shared workspace hook. Archived tools, rules-driven prices, currency mismatches and removed rows require individual review.

The AI request UI supports clarification, proposal review, rejection, quota/error feedback and cancellation. The unconfigured local endpoint returns 503. Provider-response tests use controlled fixtures and do not verify a live model. PDF/XLSX extraction, hosted approval authority, account credit balances and backend persistence remain deferred with API integration.

## UI-09 · Review and publishing

Test revocation, exact checksum, separate approval authority, publish races, private data projection and rollback.

- [x] Full-screen customer preview
- [x] Preview-link request, expiry and revocation UI
- [x] Client approval-link UI (FR-17)
- [x] Local business review and snapshot approval
- [x] Pre-publish validation
- [x] Publish confirmation and connected-response validation
- [x] Public URL response display and copy
- [x] Website embed code from a confirmed public URL
- [x] QR response display and download
- [x] Publishing settings
- [x] Unpublish/rollback request UI and local draft restore
- [x] Version comparison
- [x] Local UI verification and handoff

- [ ] API integration, independent approval authority and hosted publication verification
- [ ] Server-generated secure links and QR images, expiry and revocation enforcement

Open My tools, select a tool and choose Review and publish. Reviewed versions contain a projection of customer configuration and publishing settings, with SHA-256 checksums and up to 20 retained versions. Internal business metadata, source documents and tool history are excluded from the review snapshot. Changed settings invalidate the current review. Restoring a version updates the local draft and removes its rate-card link.

The local service returns 503 until integration. Connected-response tests use fixtures to verify URL/embed display, checksum matching, revocation and unpublish feedback. They do not verify server authorization or public delivery. QR images are supplied by the future publishing service. Live delivery status is held for the current page session pending a server status endpoint.

## UI-10 · Customer widgets

Verify en, ur, es, nl and ar parity, small embeds, server recalculation, stale prices and duplicate submissions.

- [x] Calculator
- [x] Quotation and estimator
- [x] Recommendation quiz
- [x] Product configurator
- [x] Eligibility assessment
- [x] Multi-step questionnaire
- [x] Interactive results and comparisons
- [ ] Smart add-on recommendations (FR-19)
- [x] Device-local lead request and consent
- [x] Customer confirmation
- [x] Multilingual rendering and RTL (FR-21)
- [x] Local UI verification and handoff
- [ ] Server recalculation, stale price checks and duplicate request protection

The Customer widget link on tool detail opens the local preview. It reuses the versioned builder schema and pricing evaluator. The widget supports multi-step questions, typed quantity, result comparison, five languages and RTL. Contact requests require consent and are stored in this browser for local review. Public lead submission, server pricing checks, smart add-on rules and cross-device delivery are deferred until the widget APIs are available.

## UI-11 · Leads and analytics

Reconcile events with aggregates, consent and retention. Test restricted PII fields, safe exports and delivery retries.

- [x] Lead summary
- [x] Leads inbox
- [x] Lead detail
- [x] Qualification
- [x] Customer information
- [x] Status management
- [x] Lead search and filters
- [x] Notes and follow-ups
- [ ] WhatsApp delivery integration
- [x] Consent-gated email compose
- [x] CSV export
- [x] Consent and privacy
- [x] Analytics dashboard
- [x] Interactive time series
- [x] Conversion funnel
- [x] Abandonment analysis
- [x] Individual widget performance
- [x] Traffic sources
- [x] Device breakdown
- [ ] Geographic breakdown requires analytics service
- [x] 7, 30 and 90 day period filtering
- [x] Leads CSV export and on-screen reports
- [x] Local phase verification and handoff
- [ ] Hosted event reconciliation, server authorization, retention and notification retries

My tools links to Leads and Analytics. The local widget records one view, start, calculation and submission per preview session. Leads retain customer contact details in this browser with explicit consent. The inbox supports qualification, notes, follow-up dates, search and safe CSV export. Analytics summarizes local sessions by day, stage, tool, source and device. Hosted events, restricted tenant access, delivery retries, geographic data and retention policy enforcement require the deferred APIs.

## UI-12 · Business, teams and settings

Test role changes, last owner, tenant isolation, overrides, secret handling and deletion. Profile changes require review before repricing.

- [x] Business name
- [x] Central business profile (FR-22)
- [x] Logo and branding
- [x] Business contacts
- [x] Business addresses
- [x] Currency and tax preferences
- [x] Reusable business facts
- [x] Multiple workspaces
- [x] Local team invitation preparation
- [x] Local role configuration and last-owner protection
- [x] Member management
- [x] Local configuration activity log
- [x] Personal profile
- [x] Password and security
- [x] Notification preferences
- [x] Language preferences
- [x] Appearance preferences
- [x] WhatsApp connection configuration
- [x] Email sender configuration
- [x] Webhook URL configuration
- [x] Data export
- [x] Account deletion confirmation and unavailable-service feedback
- [x] Local UI verification and handoff

- [ ] Hosted invitations, membership authorization, delivery and account deletion
- [ ] Server audit records, webhook signatures and tenant isolation verification

Workspace settings is available from the dashboard at /settings. The device profile stores business details, logo, branding, reusable facts and preferences. Profile changes do not reprice existing drafts. Team changes configure the local workspace only, with last-active-owner checks and duplicate invitation prevention. Account recovery links reuse the authentication flow. Multiple authenticated workspaces use the existing directory. Dark appearance and RTL preferences apply to this settings screen. Integration details remain unverified until APIs are connected. JSON exports contain the local workspace configuration and should be handled as private data.

## UI-13 · Subscriptions, billing and paywalls

Verify signed webhooks, reordered events, paid entitlements, cancellation and preserved drafts in sandbox.

- [x] Plan information
- [x] Pricing comparison
- [x] Monthly and yearly switch
- [x] Upgrade modal
- [x] Upgrade and capacity request UI
- [x] Usage warnings
- [x] Secure checkout handoff UI
- [x] Payment method summary and portal handoff
- [x] Billing history
- [x] Invoice download links from billing responses
- [x] Cancellation
- [x] Downgrade
- [x] Failed payment recovery
- [x] Local UI verification and handoff

- [ ] Live checkout, subscription entitlements and feature enforcement
- [ ] Signed webhooks, payment provider sandbox and reordered-event verification

Open /billing from Workspace settings. Plan prices, limits, payment summaries and invoice links come from a validated billing response. No price catalogue is assumed for production. Monthly and annual totals are supplied by the service. Change requests carry an idempotency key and the subscription revision. Client redirect success does not grant a plan. The unconfigured local endpoint returns 503. Tests use labelled fixture plans to verify confirmation, redirects, cancellation state and unavailable-service feedback. Hosted provider setup and integration are deferred by the owner.

## UI-14 · Platform administration

Verify MFA, support scope, tenant boundaries, audit trail and recovery.

- [x] Admin dashboard
- [x] User and workspace management UI
- [x] Subscription reconciliation request UI
- [x] Template activation and retirement UI
- [x] AI usage monitoring
- [x] Platform usage and costs
- [x] Audit logs
- [x] Suspension and restore confirmation UI
- [x] System health
- [x] Local UI verification and handoff

- [ ] Server administrator authorization, MFA and support scope enforcement
- [ ] Tenant isolation, authoritative audit storage and operational recovery verification

Open /admin for platform administration. The unavailable local service returns 503 and exposes no records. Connected UI requires a response with verified MFA and explicit support scope. Data tables include bounded returned collections, search, status filters and local pagination. Sensitive requests require a support reason and exact record-ID confirmation, with an idempotency key and record revision. Responses with a different support scope are rejected. UI counts describe returned scoped records, not assumed platform totals. Template, subscription, suspension and health actions await server confirmation before updating the screen. Controlled service fixtures cover local UI behavior. APIs remain deferred by the owner.

## UI-15 · Integration and release verification

Record commands, environment, fixtures, actual results and unresolved blockers. Deployment requires separate authority.

- [ ] Complete authenticated owner and customer journeys
- [ ] Real PostgreSQL and two-tenant denial tests
- [ ] Contract and migration checks
- [x] Existing local numerical and boundary fixtures
- [ ] Expanded server numerical agreement and property tests
- [x] Local failure, stale-tab and concurrent-session regression checks
- [ ] Hosted concurrency and provider-failure checks
- [ ] Accessibility and assistive technology review
- [x] Chrome full suite and Firefox/WebKit critical regression selection
- [ ] Localization and RTL
- [ ] Performance and resource measurements
- [x] Production dependency audit
- [ ] Hosted security and authorization verification
- [ ] Backups, rollback and restore
- [ ] CI and release evidence
- [ ] Phase verification and handoff

### UI-15 local release evidence

See UI-RELEASE-VERIFICATION.md for actual commands, fixtures, timing and blockers. Chrome passed 42 frontend journeys, auth fixtures passed 13 checks, Firefox passed 7 critical checks and WebKit passed 7. Lint and TypeScript passed. Production audit reported zero vulnerabilities in 289 dependencies. The application build was already verified against the unchanged UI-14 application commit. No hosted release readiness is claimed. APIs remain deferred by the owner. Manual Narrator listening and complete language review remain pending.

## API integration progress

INT-00 local services are configured on the backend branch. INT-01 is verified through a production Studio browser, local signed-auth fixture, real NestJS and PostgreSQL. The journey creates a workspace, finishes onboarding, loads the stored tool, obtains the same server-calculated price and denies a second tenant. Hosted Supabase remains deferred. Workspace BFF bodies are bounded while reading streams and forward safe retry/request/version headers.

Connected saved tools are available from the authenticated workspace sidebar. Their listing and simulation use the API. Other local tools screens continue to await their lifecycle/template integration in INT-02.

## UI-12 connected BE-12 follow-up

- [x] Connected Settings uses real local APIs for business facts/history/tool bindings/impact review, team invitations/roles, personal profile and preferences, weekly digest opt-in, webhooks and data governance.
- [x] A second signed-in recipient accepts an invitation. Server authorization and last-owner rules remain authoritative.
- [x] Production browser acceptance passed on merged development: save/reload, fact binding and reviewed draft update, personal preferences/digest, invitation acceptance, webhook setup, full workspace download, confirmation gating and 390px layout.
- [x] API/Studio builds and source lint/types passed. Existing controls, tokens, dropdowns and Settings styling were reused.
- [ ] Hosted Supabase/Storage/Resend and previously postponed manual screen-reader listening remain pending by owner instruction. These are not reported as passed.

BE-12 local scope is closed. BE-13 has not started; the owner handles pushes.

## UI-13 connected BE-13 follow-up

- [x] Existing premium billing screens now load real workspace plans, limits, usage and invoice history, with owner-only API authorization.
- [x] Explicit local checkout/portal supports signed settlement, payment failure/recovery, cancellation/resume, scheduled downgrade and invoice download without collecting card data.
- [x] Plan values/restrictions are centrally configured; API quota errors guide owners to workspace billing. Local sandbox and unavailable hosted-provider states are explicit.
- [x] Production browser acceptance passed for upgrade consent, settlement, invoice download, cancel/resume, scheduled downgrade, preserved drafts and a 390px viewport. All three previous billing UI regressions passed.
- [ ] Hosted Polar credentials/product setup and live payment/webhook verification remain pending. Existing hosted Supabase and manual screen-reader deferrals are unchanged.

BE-14 is not started. Final combined development evidence is recorded in BACKEND-CHECKLIST.md.

BE-13 combined development acceptance passed on `6537f5c` with backend `602be1b` and frontend `2726ca4`: production builds and connected billing browser test (1 passed, 18.8 seconds). Hosted payment verification and existing manual/hosted deferrals remain pending. BE-14 is not started.

## UI-14 connected BE-14 follow-up

- [x] Existing premium administration screens connect to real scoped admin APIs with server-verified MFA, DB platform roles and expiring support grants.
- [x] Inspect users/workspaces/subscriptions, suspend/restore within scope, activate/retire system templates, view recorded usage/estimated costs, audit history and live queue/system status. Subscription inspection stays read-only.
- [x] Same-origin BFF, enrolled TOTP challenge, bounded requests, loading/denied/error/success states and automatic expiry hiding are implemented. Shared controls/tokens/styles are reused; long IDs and tables remain contained on mobile.
- [x] Source production browser acceptance passed (1 test, 39.4 seconds); all 3 existing UI-14 regressions passed (7.2 seconds), including axe and 320px accessibility/responsiveness. The connected journey covers 390px layout, denial, actual scope/role, suspend/restore, template changes, audit and CSRF denial.
- [ ] Hosted Supabase MFA enrollment/challenge and prior hosted/manual screen-reader deferrals remain pending. No hosted readiness claim.

Final combined development verification follows in BACKEND-CHECKLIST.md. BE-15 is not started.

BE-14 combined development acceptance passed on `16912a3`: backend `ba00963`, frontend `1f134d2`, merged production builds and connected admin browser journey (1 passed, 16.2 seconds). Existing admin UI tests include axe and responsive checks; long real IDs/health tables are contained at 390px. Hosted MFA/provider and prior manual checks remain pending. BE-15 is not started.

## UI-15 / BE-15 connected local release verification

- [x] Owner review/approval, version publication, rollback/unpublish, distribution links and expiring private review connect to authenticated backend APIs. New draft edits require a saved checkpoint for version publication.
- [x] Independent public /w/:slug, safe iframe loader and private /preview/:token renderer use authoritative server calculations. Customer consent, stable retry payload/key, stale-version/reload handling, real receipts and owner CRM persistence are verified.
- [x] All 9 signed-auth connected journeys passed against real local PostgreSQL/API (2.0 minutes); 9 targeted UI/security regressions passed (12.6 seconds), including malformed configs, XSS escaping/private-data exclusion, private-review isolation, RTL, publishing and customer flows.
- [x] Local public customer journey includes axe, 390px layout and a lost server-response retry without duplicate inquiry. Existing narrow RTL/legacy publishing/customer UI regressions are retained.
- [x] Frontend lint/types/production build passed. Standalone public scripts total 4892 gzip bytes (level 9), below the proposed 150000-byte JS budget; initial baseline and >10% growth check are recorded in docs/testing/public-runtime-baseline.json.
- [ ] Existing manual screen-reader and hosted/provider/remote CI verification remain deferred. No production SLO or deployment claim.

Final combined development references follow in BACKEND-CHECKLIST.md. Main merge and deployment remain explicitly owner-controlled.

BE-15 / INT-11 local acceptance is complete: backend `9858a12` and frontend `e9be1f5` merged into development (`6cc4f1a`). Merged API/Studio production builds, standalone runtime budget (4912 gzip bytes) and the real owner/customer browser journey passed (1 test, 17.8 seconds). Full evidence and remaining hosted/remote CI/manual gates are recorded in docs/releases/BE15-LOCAL.md. No main merge, push or deployment.

## Owner amendment: server workspace consolidation on development

- [x] `/` and legacy device-only routes forward to existing authenticated workspace screens; no seeded product dashboard or local save fallback.
- [x] Production Studio source contains no localStorage/sessionStorage calls. Old browser data remains untouched and unused.
- [x] Tools lifecycle uses actual backend persistence and revision checks; direct editor access and role-aware actions reuse the connected implementation.
- [x] Dashboard uses authoritative overview/activity/usage; private-review revoke now calls the existing server endpoint.
- [x] Independent Chrome → logout/login → Firefox edit → Chrome reload persistence acceptance passed, with empty browser storage in both browsers.
- [x] Final frozen-build verification passed: 46 UI regressions, 10 connected journeys (including independent Firefox persistence) and 14 auth/transport tests. Lint, types, build, formatting, staged credential-pattern scan and public-runtime budget passed. See [the consolidation report](docs/releases/DEV-LIVE-WORKSPACE.md) for actual evidence and still-open hosted/manual gates.

This amendment supersedes earlier references to active device-only product paths. It preserves existing feature IDs, locale/RTL foundations and isolated customer simulation. No backend source, migration, main merge or deployment is introduced by this consolidation.
