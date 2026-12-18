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

- [ ] Welcome experience
- [ ] Business information
- [ ] Industry selection
- [ ] Business objectives
- [ ] Industry-specific adaptive questionnaires (FR-18)
- [ ] Smart template recommendations (FR-14)
- [ ] Business branding
- [ ] Currency, country and timezone
- [ ] Rate-card upload entry and review
- [ ] Save and resume setup (FR-15)
- [ ] Completion and dashboard handoff
- [ ] Phase verification and handoff

## UI-04 · Dashboard and navigation

Check counts against authorized data, switch tenants, drill into metrics and complete first-use tasks.

- [ ] Dashboard layout
- [ ] Sidebar navigation
- [ ] Workspace switching
- [ ] Performance cards
- [ ] Interactive analytics charts
- [ ] Date range dropdown
- [ ] Custom date range
- [ ] Recent tools
- [ ] Quick actions
- [ ] Recent activity feed
- [ ] Notification center
- [ ] Global search
- [ ] Getting started checklist
- [ ] Usage and subscription summary
- [ ] Personalized recommendations
- [ ] Dashboard empty states
- [ ] Phase verification and handoff

## UI-05 · My Tools and template library

Verify persistence, permissions, filters and selection across pages, cancellation and recovery from partial failures.

- [ ] Tools listing
- [ ] Grid and list views
- [ ] Tool search and status filters
- [ ] Sorting and pagination
- [ ] Tool detail page
- [ ] Edit existing tool
- [ ] Duplicate tool
- [ ] Rename tool
- [ ] Archive and restore
- [ ] Delete confirmation
- [ ] Bulk actions
- [ ] Version history
- [ ] Individual tool analytics
- [ ] Publishing management
- [ ] Template listing
- [ ] Industry categories
- [ ] Template search and advanced filters
- [ ] Template details
- [ ] Interactive template previews
- [ ] Recommended templates
- [ ] Saved and favorite templates
- [ ] Template customization
- [ ] Start from scratch
- [ ] Phase verification and handoff

## UI-06 · Visual widget builder

Verify the same versioned draft survives edits, conflicts and reload. Simulation produces no production side effects.

- [ ] Visual workspace
- [ ] Component library
- [ ] Drag-and-drop with keyboard alternative
- [ ] Field configuration
- [ ] Multi-step forms
- [ ] Results configuration
- [ ] Theme and branding editor
- [ ] Desktop, tablet and mobile previews
- [ ] Live sample customer mode (FR-16)
- [ ] Undo and redo
- [ ] Autosave and recovery
- [ ] Advanced settings
- [ ] Phase verification and handoff

## UI-07 · Rules and pricing

Run independent golden and boundary fixtures, reject cycles, invalid types and unsafe expressions.

- [ ] Conditional visibility
- [ ] Formula builder
- [ ] Pricing rules editor
- [ ] Decision logic builder
- [ ] Lookup tables and matrices
- [ ] Validation rules
- [ ] Deterministic decimal evaluation and server agreement
- [ ] Phase verification and handoff

## UI-08 · AI, documents and rates

Test hostile files, uncertain values, stale changes, cancellation, quotas and provider failures. Preserve published prices.

- [ ] AI creation assistant
- [ ] Natural-language editing
- [ ] AI clarification questions
- [ ] Formula suggestions
- [ ] Generated configuration review
- [ ] Accept and reject proposed changes
- [ ] AI generation progress
- [ ] Error and retry experience
- [ ] AI usage and credit limits
- [ ] PDF, Excel and CSV upload including menus, catalogues and rate cards
- [ ] File drag and drop
- [ ] Processing progress
- [ ] Extracted data review
- [ ] Source comparison
- [ ] Data correction
- [ ] Rate-card library
- [ ] Rate-card version history
- [ ] Rate change detection (FR-20)
- [ ] Approval and affected widgets review
- [ ] Phase verification and handoff

## UI-09 · Review and publishing

Test revocation, exact checksum, separate approval authority, publish races, private data projection and rollback.

- [ ] Full-screen customer preview
- [ ] Secure preview links
- [ ] Shareable client approval (FR-17)
- [ ] Business approval
- [ ] Pre-publish validation
- [ ] Publish confirmation
- [ ] Public URL
- [ ] Website embed code
- [ ] QR generation
- [ ] Publishing settings
- [ ] Unpublish and rollback
- [ ] Version comparison
- [ ] Phase verification and handoff

## UI-10 · Customer widgets

Verify en, ur, es, nl and ar parity, small embeds, server recalculation, stale prices and duplicate submissions.

- [ ] Calculator
- [ ] Quotation and estimator
- [ ] Recommendation quiz
- [ ] Product configurator
- [ ] Eligibility assessment
- [ ] Multi-step questionnaire
- [ ] Interactive results and comparisons
- [ ] Smart add-on recommendations (FR-19)
- [ ] Lead submission
- [ ] Customer confirmation
- [ ] Multilingual rendering and RTL (FR-21)
- [ ] Phase verification and handoff

## UI-11 · Leads and analytics

Reconcile events with aggregates, consent and retention. Test restricted PII fields, safe exports and delivery retries.

- [ ] Lead summary
- [ ] Leads inbox
- [ ] Lead detail
- [ ] Qualification
- [ ] Customer information
- [ ] Status management
- [ ] Lead search and filters
- [ ] Notes and follow-ups
- [ ] WhatsApp inquiries
- [ ] Email notifications
- [ ] CSV export
- [ ] Consent and privacy
- [ ] Analytics dashboard
- [ ] Interactive time series
- [ ] Conversion funnel
- [ ] Abandonment analysis
- [ ] Individual widget performance
- [ ] Traffic sources
- [ ] Device breakdown
- [ ] Geographic breakdown
- [ ] Period comparison
- [ ] Reports and exports
- [ ] Phase verification and handoff

## UI-12 · Business, teams and settings

Test role changes, last owner, tenant isolation, overrides, secret handling and deletion. Profile changes require review before repricing.

- [ ] Business name
- [ ] Central business profile (FR-22)
- [ ] Logo and branding
- [ ] Business contacts
- [ ] Business addresses
- [ ] Currency and tax preferences
- [ ] Reusable business facts
- [ ] Multiple workspaces
- [ ] Team invitations
- [ ] Roles and permissions
- [ ] Member management
- [ ] Workspace activity logs
- [ ] Personal profile
- [ ] Password and security
- [ ] Notification preferences
- [ ] Language preferences
- [ ] Appearance preferences
- [ ] WhatsApp integration
- [ ] Email configuration
- [ ] Webhooks
- [ ] Data export
- [ ] Account deletion
- [ ] Phase verification and handoff

## UI-13 · Subscriptions, billing and paywalls

Verify signed webhooks, reordered events, paid entitlements, cancellation and preserved drafts in sandbox.

- [ ] Plan information
- [ ] Pricing comparison
- [ ] Monthly and yearly switch
- [ ] Upgrade modal
- [ ] Feature paywalls
- [ ] Usage warnings
- [ ] Checkout
- [ ] Payment methods
- [ ] Billing history
- [ ] Invoice downloads
- [ ] Cancellation
- [ ] Downgrade
- [ ] Failed payment recovery
- [ ] Phase verification and handoff

## UI-14 · Platform administration

Verify MFA, support scope, tenant boundaries, audit trail and recovery.

- [ ] Admin dashboard
- [ ] User and workspace management
- [ ] Subscription management
- [ ] Template management
- [ ] AI usage monitoring
- [ ] Platform usage and costs
- [ ] Audit logs
- [ ] Suspension
- [ ] System health
- [ ] Phase verification and handoff

## UI-15 · Integration and release verification

Record commands, environment, fixtures, actual results and unresolved blockers. Deployment requires separate authority.

- [ ] Complete authenticated owner and customer journeys
- [ ] Real PostgreSQL and two-tenant denial tests
- [ ] Contract and migration checks
- [ ] Numerical and property tests
- [ ] Failure and concurrency tests
- [ ] Accessibility and assistive technology review
- [ ] Responsive and cross-browser regression
- [ ] Localization and RTL
- [ ] Performance and resource measurements
- [ ] Security and dependency scans
- [ ] Backups, rollback and restore
- [ ] CI and release evidence
- [ ] Phase verification and handoff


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
