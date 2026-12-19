# Development onboarding and role-aware Studio acceptance

Owner scope: finish the remaining onboarding and role-based UI gaps directly on development, then verify an existing hosted test environment if available. No deployment, provisioning, migrations, backend changes or main merge.

## Acceptance and implementation

- Business setup runs for an unconfigured workspace. A saved business industry in the authenticated settings bootstrap sends subsequent creation to the existing short template/blank-tool catalogue; the full onboarding entry forwards there too. An explicit unfinished session remains resumable. Creating another tool does not rewrite the business profile.
- Setup steps have URLs and browser Back/Forward handling. Refresh and sign-in use the server session. Save & exit preserves it. Cancel and Start fresh explicitly confirm and mark the old session abandoned using its current revision; existing tools/profile remain intact. A conflict stops navigation and offers reload instead of silently discarding.
- The dashboard reads authenticated settings first and calls editing-only discovery APIs only for editing roles, so an analyst can load the workspace. Primary setup/create actions and customer inbox navigation reflect the role.
- Shared role controls mirror existing NestJS permissions: owner/admin/editor edit tools and prepare private review links; owner/admin approve, publish, rollback and unpublish; only owner manages billing. Analysts inspect tools and schemas, run isolated server simulations, read resources and analytics, without editing controls, customer inbox or notifications.
- Protected consumers mount only after the bounded settings lookup succeeds. Permission errors expose retry/sign-in/navigation and never enable controls as a fallback. The backend independently authenticates and authorizes every request. A refreshed page rereads changed membership permissions.
- Existing components, tokens, schemas and template creation are reused. Dropdown gained an optional disabled prop. Setup actions wrap at narrow widths; no new dependencies or alternative persistence. Mobbin remains unconnected; no new Mobbin research or full visual redesign is claimed.

## Risk-based verification

| Risk                                                     | Verification                                                                                                                                      |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Business setup repeats or changes an established profile | Real first-setup journey, second blank-tool creation, profile revision comparison and direct onboarding redirect                                  |
| Lost setup on refresh/history or accidental cancellation | Real session resume, Back/Forward, refresh, confirmed cancel/fresh and stored abandoned state                                                     |
| Concurrent changes silently discarded                    | Injected 409 at cancellation, database session remains in progress, explicit reload then successful cancellation                                  |
| Role-only UI conceals missing server protection          | Real invitations for analyst/editor/admin; valid revision headers on direct forbidden API requests; positive admin approval/private review checks |
| Stale membership privileges                              | Owner downgrades editor through the members API; member reopens builder and gets read-only controls                                               |
| Permission service unavailable                           | Injected 503 prevents mounting draft controls or requesting the draft, followed by retry                                                          |
| Read-only users lose permitted work                      | Analyst can inspect rules and run a real server simulation; resource/analytics reads remain available                                             |
| Responsive/accessibility regression                      | 320px RTL setup screenshot, overflow assertion and axe WCAG checks; existing product regression suite                                             |
| Shared consumers regress                                 | Studio lint/types/build, default browser suite and connected journeys against real local NestJS/PostgreSQL                                        |

## Verification record

Baseline before implementation: existing signed-auth first-setup and canonical builder journeys passed (2/2). Intermediate runs caught a clickable empty-workspace link during Tools loading, which is now gated by loaded workspace data. New tests also needed the actual template label, asynchronous saved-session URL assertions and valid If-Match headers to reach server authorization; no assertion was weakened. Targeted onboarding and three invited roles passed before the final additional failure/simulation checks.

The final frozen application build passed all 75 browser checks in sequence: 46 default Studio regressions (1.8 minutes), 15 connected real local NestJS/PostgreSQL journeys (1.9 minutes), and 14 auth/transport checks (17.9 seconds). No cases were skipped. Commands: `pnpm --filter studio exec playwright test`, then `--config playwright.connected.config.ts`, then `--config playwright.auth.config.ts`. The connected/default suites used the already documented shared local upload-root override; the existing API on port 3001 was not stopped or reconfigured. Test identity uses the explicit loopback signed-auth fixture with real local database persistence; it does not verify hosted Supabase or provider delivery. The existing billing UI contract tests now create a real authenticated owner/workspace before injecting billing response states; financial consent, revision/idempotency, invoice and outage assertions remain intact. Real billing persistence/settlement is covered separately by the connected backend journey. An intermediate outage test selected both the application alert and Next route announcer; the assertion was scoped to the application main region and then passed.

Local lint, TypeScript and production build gates passed after the final application change. The tracked-file credential-pattern scan passed; it is not a full Gitleaks/history audit. The app source scan has no localStorage/sessionStorage references. No API endpoint, backend permission, database schema, dependency or lockfile changes were made.

Resource review: permission bootstrap requests use the existing no-store, 16-second bounded client, abort on unmount and have no background retry loop or permission cache. The dashboard omits editing-only discovery reads for analysts. Existing timer/listener cleanup is retained; setup history listeners are removed on unmount. No public runtime or AI execution behavior changes. Rate-limit/database/load implementation changes are not applicable to this frontend scope; hosted enforcement and load measurements remain unverified.

The public widget compressed JS remains 4,912 bytes (unchanged from the previous accepted baseline, below the 150,000-byte cap). The current Chrome dashboard encoded-JS observation is 192,688 bytes versus the previous recorded 191,441 bytes (1,247 bytes / approximately 0.65% growth); this is a local page-resource observation, not a field Web Vitals or latency/availability result. This is the final default-suite observation. New 320px RTL onboarding and analyst-builder screenshots were visually inspected; no new full-product visual review or manual screen-reader check is claimed.

## Quality gate disposition

| Gate                                                 | Result and scope                                                                                                                                                     |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Acceptance, refresh and cross-browser persistence    | Passed locally; all 15 connected journeys, including Chrome/Firefox and sign-out/sign-in                                                                             |
| Lint, types, build, formatting and diff hygiene      | Passed; `pnpm lint:studio`, `pnpm typecheck:studio`, `pnpm build:studio`, changed-file Prettier and Git diff checks                                                  |
| Regression and auth transport                        | Passed; 46 default and 14 loopback auth/transport cases                                                                                                              |
| Roles and tenant isolation                           | Passed locally; real member invitations, API denials with valid revisions, role downgrade, foreign tenant denial and failed lookup/retry                             |
| Accessibility/responsiveness                         | Automated checks and scoped screenshot review passed; manual screen-reader listening remains unverified                                                              |
| Security review                                      | Existing server authorization retained; tracked-file credential-pattern scan passed; no new full history/dependency audit claimed                                    |
| Resource/performance review                          | Bounded/aborted permission reads and listener cleanup reviewed; runtime budget and local dashboard JS observation recorded above; production latency/load unverified |
| Database/migrations/rollback                         | Schema/migrations not applicable; code revert preserves server data                                                                                                  |
| Hosted/provider, remote CI and production acceptance | Blocked/unexecuted as described below; not counted as passed                                                                                                         |

## Hosted blocker and release boundary

The owner confirmed that no hosted test environment is configured. The existing Studio/API configuration uses loopback services and unset/placeholder Supabase configuration; API database/Redis endpoints are local and Polar credentials are unset/placeholder. No secret values are included here. Hosted identity, OAuth/email confirmation and recovery, private storage, payment provider/webhooks, hosted tenant persistence and independent-machine verification cannot run without a provisioned test environment and approved test accounts. No hosted network journey, production load/availability or manual screen-reader result is counted as passed. Remote CI execution is also separate.

No database migration or business-data cleanup is needed. Rollback is a code revert, preserving all server records including explicitly abandoned setup sessions. No deployment is performed.
