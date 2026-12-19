# Development: live workspace and Tools consolidation

Owner scope: remove sample/device-only business persistence, use authenticated server workspaces and complete Tools CRUD, refine existing spacing/copy, then verify refresh, sign-out/sign-in and an independent browser. Work continues directly on development after BE15. No main merge, deployment, hosted provisioning or migration is part of this change.

## Implementation checklist

- [x] Preserve the superseded backend-checkout frontend scaffold in a named recoverable stash; backend working tree is clean.
- [x] Push completed frontend e9be1f5; development already contains frontend e9be1f5 and backend 4601d03.
- [x] Retire device-only entry pages by forwarding validated workspace/tool context to existing connected screens.
- [x] Remove browser workspace/setup/customer persistence and hardcoded sample records; leave old browser data untouched and unused.
- [x] Dashboard reads actual overview, activity and usage endpoints; recent tools include library/builder work, independently of onboarding sessions.
- [x] Tools use server list/filter/sort/cursor, creation, draft editing, rename, intentional duplication, archive/restore and confirmed deletion.
- [x] Add direct edit access, server-role action states, recoverable revision reload, duplicate-submit guards and focused spacing/copy corrections.
- [x] Connect existing private-review revocation instead of keeping a local-only publisher.
- [x] Final full browser regression, independent Chrome/Firefox persistence acceptance and authentication regression.
- [x] Final diff, formatting, source/secret checks. Commit/push are reported by Git separately.

## Data and UX contract

Business data belongs to authenticated NestJS/PostgreSQL services, not localStorage/sessionStorage. There is no browser-data import, silent local fallback, fake successful save or seeded production dashboard. Unsaved form/editor state remains transient React state. Authentication uses the existing HttpOnly cookie mechanism. Workspace/tool context lives in validated URLs. Legacy storage is neither read nor deleted.

The separate public customer runtime remains independent of Studio and records only real server-authorized activity/submissions. Draft customer tests use the existing isolated server evaluator. Notification/activity counters are not presented as cross-device read receipts without a server contract.

The dashboard uses bounded server queries and real totals. Navigation reflects URLs. Existing components, tokens and typography remain; changes focus on spacing, explicit edit actions and clear states. Mobbin remains unconnected; no new paid-screen research is claimed. Existing research remains applicable to the retained design system.

## Risk-based verification and test migration

Existing local-preview journeys are migrated individually onto the canonical connected screens and the same signed-auth local API/database harness as release acceptance. Preserve numerical rounding/boundaries/cycles, hostile imports, CSV formula protection and last-owner tests. Retain coverage of favorites, search, sorting/pagination, cross-page selection, archive/restore, delete cancellation, field reorder/undo/redo, revision conflicts, upload review/versioning, AI review/rejection/quota failure, publication snapshots/revocation and consent/idempotent customer submission.

Provider-response injection is limited to explicit frontend AI failure/review cases; draft validation and persistence still use the real backend. Such tests do not verify a hosted AI provider. Existing connected journeys exercise the actual backend, permissions and PostgreSQL. A new independent Firefox login must read Chrome's saved draft and save an edit visible after Chrome reload, with empty localStorage/sessionStorage in both browsers.

Baseline before this consolidation: nine connected BE15 journeys. The first expanded run passed those nine; the added persistence test exposed a selector ambiguity and inherited Chrome launch channel, both addressed before final rerun. Lint/types and production compilation passed during implementation. Final results are recorded below only after execution.

## Release boundaries and rollback

No database schema changes. Roll back by reverting this code commit; never reset business data. Preserve backend/frontend branch history and the named scaffold stash. Hosted Supabase/OAuth/email/storage/Polar verification, production load/availability and existing manual screen-reader listening remain separate gates. Local checks do not establish absolute security, zero defects or 100% production readiness.

## Execution notes

The first complete 46-case regression run passed 42 cases. Four failures were resolved through dashboard hydration readiness, explicit saved decimal display, upload readiness/environment diagnosis and the canonical iframe-field label. A subsequent full run passed 44/46; the remaining upload failure was a real local multi-worker storage-root mismatch, and the iframe test still used the prior label after formatting changed its text layout. Assertions/timeouts were not relaxed.

The existing development API on port 3001 and browser fixture share the document queue. In this machine's local driver, all consumers must use the same absolute private-upload root. `BUILDKIT_FIXTURE_UPLOAD_ROOT` is an explicit optional test setting forwarded as `LOCAL_UPLOAD_ROOT`. It avoids stopping the user's API and does not change production storage behavior. Production continues to reject local storage drivers. No API source was modified.

Visual review of captured desktop and 320px RTL dashboards found cramped metric labels and an inherited link-color rule obscuring the primary empty-state action. Scoped CSS fixes retain the current design system. The first dashboard resource observation measured 191441 encoded JavaScript bytes. The earlier preview observation was 189411 bytes (+2030, about 1.1%); these different routes/workloads are a directional comparison, not a controlled performance regression claim. No field latency/Core Web Vitals or production-load claim is made.

CI retains its existing pinned actions and now includes Firefox in the browser installation because the new acceptance test uses an actual independent Firefox process. No local dependencies were installed.

## Final verified results

Final frozen source/build: `pnpm lint:studio`, `pnpm typecheck:studio`, `pnpm build:studio` and changed-file Prettier checks passed. The final sequential Chrome run passed all 46 default Studio tests (2.0 minutes), all 10 connected signed-auth/NestJS/PostgreSQL journeys (1.4 minutes, including independent Firefox persistence), and all 14 unchanged auth/transport checks (22.4 seconds). That is 70 cases; the auth suite uses loopback identity/transport fixtures, not hosted Supabase. No test is skipped to accommodate local-preview removal.

The final upload/version case passed with the shared local worker storage root. Real private-review revocation and unpublish passed. Saved edits survive reload, logout/login and independent Firefox login; a Firefox edit is visible after Chrome reload. Both browsers had empty localStorage/sessionStorage. Final production source scan found zero references to either browser store. Desktop and 320px RTL screenshots were inspected; narrow metric wrapping and the inherited CTA color were corrected.

The staged diff/whitespace review and tracked credential-pattern scan passed. This lightweight scan supplements review and is not a fresh full Gitleaks/history scan. The standalone customer-runtime guard passed at 4912 gzip bytes against its 150000-byte cap; customer scripts are unchanged. Dashboard JS observation remained 191441 encoded bytes. No new dependency, backend source change, migration, main merge, service provisioning or deployment. The original API on port 3001 remained running throughout.

Hosted identity/storage/email/payment providers, remote CI execution, production load/availability and prior owner-deferred manual screen-reader verification remain unverified by this local change. These are not counted as passed. The superseded backend-checkout scaffold remains recoverable in its named stash and is deliberately not merged over the newer frontend.
