# Authentication UX and automatic routing

Owner scope: disable Google with a V2 tooltip; remove manual Check session/Continue to workspace links; automatically route verified sessions; add password visibility and polish sign-in/signup validation, spacing and typography. Development only; no push/deployment.

Baseline: previous local acceptance passed 84 distinct checks, including 14 auth/transport cases. No backend/schema/dependency changes.

The Next.js proxy validates Supabase user identity and matching backend session identity before private page access. Cookie presence alone never authorizes. Existing API role and tenant checks remain independent. Refreshed cookies propagate to the current request and browser. Revoked sessions clear cookies and return to sign-in; outages fail closed with 503 without clearing valid cookies. Bounded same-origin private return destinations prevent external redirects. Public widgets, callbacks, assets and API transport remain outside page matching. Account management and sign-out live at /account.

Password visibility is per field and transient; autocomplete/password managers and paste remain supported. Validation uses existing server length/email/code rules, puts errors beside the relevant field, focuses the first invalid input and retains non-secret return context. Google is disabled natively, with a hover/keyboard/Escape tooltip, and initiation is refused server-side. No localStorage/sessionStorage is used; sessions remain in the existing HttpOnly cookies.

Verification plan: existing auth/transport suite; Google disabled/tooltip/server rejection; no redundant links; automatic anonymous/signed-in/revoked/refresh routing; safe deep-link return and hostile destinations; outages/mismatched identity/recovery; inline validation, password toggle independence and value preservation; narrow/RTL/axe; shared UI and real connected regression suites. Actual results are recorded below. Hosted verification remains blocked by the unconfigured environment.

Implementation references: [Next.js proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) and [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/nextjs). Identity verification reuses existing provider APIs rather than trusting unverified cookie contents.

Successful POST /auth login/verification responses now return a validated internal redirect rather than the intermediate account step. Confirmed signups do the same; unconfirmed signups still require email verification. Existing /sign-in?step=account links resolve through the automatic routing policy. The static /ui-kit remains public and contains no account data. Rollback is a code revert; server business data and authentication-provider configuration are unchanged.

## Actual local evidence

- Final application lint, explicit TypeScript check and production build passed. The account route is request-rendered so runtime auth configuration is used.
- Final auth/transport suite: 18/18 passed (1.8 minutes), including signup/confirmation, independent eyes and password preservation, first-invalid-field focus, recovery without browser sign-in, keyboard/RTL/axe, disabled Google/tooltip, forged cookies, revocation, refresh, concurrent checks, CSRF, hostile return destinations, backend outage and identity mismatch/retry.
- Broader UI suite initially passed 51/55 (8.7 minutes). Three admin UI cases needed explicit authenticated fixture setup under the new page guard; their original assertions remain, and the missing-MFA case still uses a normal account. One timezone pointer click timed out. The timezone case passed an isolated retry and all four affected cases passed the final targeted rerun (36.9 seconds). All 55 distinct UI cases have therefore passed across these runs; this is not a claim of one uninterrupted green 55-case run. No dropdown source or timezone assertions were changed; the one-off scrolling timeout remains a recorded test reliability observation.
- Real local signed-auth/NestJS/PostgreSQL connected suite: 14/15 passed in the full run (1.6 minutes). The remaining logout/persistence case still expected the removed inline session-error screen. Its assertion now requires automatic sign-in navigation and an actual unauthenticated API 401, retaining the complete saved-data and independent Firefox checks. That case passed the final targeted rerun (28.8-second journey). All 15 distinct connected cases passed across these runs; no assertion of a single uninterrupted green 15-case run is made.
- Updated mobile signup screenshot was visually inspected at tmp/auth-review/signup.png. Auth forms also passed the existing narrow RTL and axe checks. No manual screen-reader listening or physical-device result is claimed.
- During the broader UI run, dashboard encoded JavaScript measured 193,929 bytes versus the prior 193,876-byte observation: +53 bytes, approximately 0.027%. This is a local resource observation, not hosted latency or field Web Vitals evidence. Public widget source is unchanged.
- Existing local PostgreSQL and configured test Redis were restarted after the drive unlock; PostgreSQL completed recovery and Redis returned PONG before connected verification. No schema, provider configuration, dependencies or unrelated Redis service changes were made.
- Final tracked-file credential-pattern scan, changed-file formatting and staged diff hygiene passed. This scan is not a full dependency/history audit.

Hosted identity, email delivery and operational sign-off still require the separately configured hosted environment described in the product acceptance report. No push or deployment was performed.

Across the recorded runs, 88 distinct local cases passed: 18 auth/transport, 55 UI/product and 15 connected. Reruns are not counted as additional cases. The account guard, authentication forms and backend source remain unchanged after the final app build; subsequent edits updated regression expectations and evidence only.
