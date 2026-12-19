# BuildKit Studio

Authenticated Studio for BuildKit. Business data is read and saved through NestJS and PostgreSQL. The browser is not a business-data store; there is no sample dashboard or local draft fallback.

- `/` opens `/workspaces`; choose/create an account workspace.
- `/workspaces?workspace=ID` displays authoritative tools, metrics, activity and usage.
- `/workspaces/tools?workspace=ID` provides template creation, search, filters, pagination and tool lifecycle actions.
- `/workspaces/builder?workspace=ID&tool=ID` edits revisioned server drafts and runs isolated customer tests.
- `/onboarding?workspace=ID` saves/resumes business setup on the server.
- `/publishing?workspace=ID&tool=ID` reviews versions, publishes/unpublishes and creates/revokes private review links.
- `/workspaces/resources`, `/workspaces/leads`, `/workspaces/settings` and `/billing` require workspace context.

Legacy `/tools`, `/builder`, `/create`, `/library`, `/resources`, `/settings`, `/leads`, `/analytics` and `/customer` entries forward to their connected equivalents when a valid workspace is provided, otherwise to the workspace directory. Legacy browser records are left untouched and ignored. `/ui-kit` is a component library, not a seeded account.

Run `pnpm dev:studio`, `pnpm lint:studio`, `pnpm typecheck:studio` and `pnpm build:studio`. After building, the default Playwright suite now uses isolated real local services through `playwright.connected.config.ts`; configure those per the connected verification section. Auth transport fixtures still run separately with `playwright.auth.config.ts` on ports 3091/3092. No hosted credentials are needed for either suite. See [the consolidation evidence](../../docs/releases/DEV-LIVE-WORKSPACE.md) for actual checks and release boundaries.

Reuse the shared [Dropdown](src/app/dropdown.tsx), controls and tokens. Preserve keyboard/focus, RTL and narrow layouts in every consumer.

## UI-02 account access

Copy .env.example to .env.local in apps/studio. Supply exact origins without trailing slashes, HTTPS outside loopback, and the Supabase project URL and sb_publishable_ key. Never use a service role. Hosted origins must match exactly. Local HTTP allows localhost and 127.0.0.1 on the configured port; other ports and origins are rejected. Configure the API independently for the same issuer, JWKS and database. Restart Studio after changing settings.

Enable email confirmations. Use {{ .ConfirmationURL }} links in both Confirm signup and Reset password email templates. Allow the exact /auth/callback and /auth/recovery/callback URLs for the Studio origin. Google sign-in is intentionally disabled until V2, both in the form and at the initiation endpoint. Its availability tooltip supports pointer and keyboard access. Provider setup below is future V2 guidance. See [templates](https://supabase.com/docs/guides/auth/auth-email-templates) and [Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

POST /auth accepts same-origin JSON up to 4 KiB. The server manages HttpOnly session cookies. Google initiation currently returns 403; the existing SDK callback is retained for future authorized OAuth use. Signup and recovery show an inbox holding screen; no email code is requested. Password fields appear only after the server verifies a recent recovery link in a separate HttpOnly cookie namespace. The confirmed-email timestamp must precede the recovery request. New passwords require 12–128 characters. Recovery uses an isolated session and requests global sign-out after update. Normal logout targets the current session. Already issued tokens may remain valid until expiry. Redact credentials, cookies and callback queries at every logging layer. Keep these routes out of shared caches.

Private page navigation checks Supabase identity and the matching GET /api/v1/auth/session identity through the Next.js proxy. Signed-in visits to /sign-in route automatically to the safe return destination or /workspaces. Signed-out private URLs retain a bounded, same-origin return destination. Outages fail closed without treating cookie presence as proof of access. Account/session management is at /account; it also rechecks on entry, return to the tab and every minute while visible. Only active memberships are shown. Workspace actions still require independent server authorization. No automatic draft import or database changes. To disable access, remove configuration and restart Studio. Revoke outstanding sessions separately.

After pnpm build:studio run pnpm --filter studio exec playwright test --config playwright.auth.config.ts from the root. Ports 3091 and 3092 must be free. This runs the SDK against loopback contract fixtures. The additional playwright.email-links.config.ts suite uses ports 3081/3082 and playwright.availability.config.ts verifies the branded outage page. Run the default suite separately. Before release verify email delivery, expired and reused links, concurrent refresh, account disablement, tenant separation and sign-out with a real test project. OAuth consent remains a separate V2 gate. Check rate limits and abuse controls, real database permissions and access logs before exposing routes publicly.

### Later setup for a hosted test project

1. Open the [Supabase dashboard](https://supabase.com/dashboard). In the project Connect dialog, copy the Project URL and publishable key. The same project must supply API identity and Studio identity. See [API keys](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys).
2. Use [Studio variables](.env.example) in apps/studio/.env.local. For the preview on port 3012 set STUDIO_ORIGIN to http://127.0.0.1:3012 and BUILDKIT_API_URL to http://127.0.0.1:3001. Set SUPABASE_URL to the project origin and SUPABASE_PUBLISHABLE_KEY to the sb_publishable_ value. Use the exact host shown in the browser.
3. Under Authentication → URL Configuration, set the test Site URL to the Studio origin and allow http://127.0.0.1:3012/auth/callback and http://127.0.0.1:3012/auth/recovery/callback. Hosted environments need their actual HTTPS origin and both corresponding callback URLs; a localhost Site URL must not be used for hosted email flows. For another port change both values. Keep production and test environments separate. [Redirect rules](https://supabase.com/docs/guides/auth/redirect-urls)
4. Under Authentication → Providers, enable Email and require confirmation. Configure the two email templates above. The built-in mailer is limited to project team addresses. Set up [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) before testing other inboxes.
5. V2 only, while Google remains disabled in Studio: create a Web application OAuth client in Google Cloud → Google Auth Platform → Clients. Use the provider callback from Supabase Authentication → Providers → Google as the Google authorized redirect URI (normally https://PROJECT_REF.supabase.co/auth/v1/callback). Paste the client ID and secret into the Supabase Google settings only. The Studio callback in step 3 is a separate redirect.
6. Supply [API variables](../api/.env.example) to the API process. Use PORT=3001 and match CORS_ALLOWED_ORIGINS to the Studio origin. Set SUPABASE_URL and omit placeholder issuer and JWKS overrides to derive them automatically. The audience defaults to authenticated. Confirm [JWT signing keys](https://supabase.com/docs/guides/auth/signing-keys) use ES256 or RS256.
7. For DATABASE_URL start with Connect → [Postgres connection string](https://supabase.com/docs/guides/database/connecting-to-postgres). Use the direct or session pooler address with a restricted application role and its own password. Keep it on the API server. A fresh database also needs the [application schema](../api/prisma/schema.prisma), grants and tenant policies reviewed and provisioned separately. Auth users alone do not create these tables. No live migrations are part of this checklist.

Local tests use their own loopback settings. Never paste database passwords, OAuth secrets or service-role keys in chat, source files or browser configuration.

## Workspace setup and dashboard

Setup requires an authenticated server workspace. Changes use the discovery-session revision contract and survive reload or a fresh authenticated browser. Conflicts pause writes until the saved version is reloaded. Completion creates a server tool; draft evaluation remains isolated from production customer submissions.

The dashboard reads backend overview/activity/usage, not a list of completed setup sessions. Recent tools therefore include manual/template creation and later edits. Workspace lists, activity and tools use bounded cursor pagination. Billing and personal/team preferences use their existing server contracts.

## Connected local onboarding verification

Build Studio, configure the backend local services using its FOUNDATION-LOCAL.md, then run `pnpm --filter studio exec playwright test --config playwright.connected.config.ts`. For separate worktrees set BUILDKIT_BACKEND_PATH to the backend apps/api directory. This starts an explicitly opted-in loopback auth fixture and real NestJS API on ports 3096 and 3095, with Studio on 3097. The fixture uses short-lived signed JWTs and the restricted local PostgreSQL role. Hosted credentials are not used. The browser test verifies workspace creation, onboarding, the stored tool, authoritative pricing and tenant denial. Servers stop with the test runner.

### Concurrent local document workers

When an already-running local API shares Redis/PostgreSQL with browser tests, its document worker may consume fixture jobs. Set `BUILDKIT_FIXTURE_UPLOAD_ROOT` to the same absolute private-upload directory used by that API, or run tests with that development worker stopped under your own control. The test harness forwards this optional setting to `LOCAL_UPLOAD_ROOT`; it never changes the running API or switches production away from private Supabase storage. Keep different databases/queues and remote storage properly isolated in deployed environments.

## Onboarding and workspace roles

The authenticated settings bootstrap determines available Studio controls. An established business profile routes subsequent creation to the short template/blank-tool catalogue. Explicit unfinished sessions still resume from the server; setup step URLs support Back/Forward and refresh. Cancel and Start fresh confirm abandonment with revision checking, preserving existing tools and business details.

Analysts can inspect saved tools, rules, resources and analytics and run isolated customer tests. Editors can edit drafts and prepare private review links. Owners/admins approve and publish; billing management belongs to owners. The backend independently enforces these permissions. A failed permission lookup never enables editing as a fallback.

See [onboarding/role acceptance and hosted verification blockers](../../docs/releases/DEV-ONBOARDING-ACCESS.md). The owner confirmed that a hosted test environment is not configured; the local signed-auth suites do not replace hosted identity/provider verification. No provisioning or deployment is included.

## Product-wide display and acceptance

Saved account appearance and layout direction now apply throughout Studio through the existing authenticated account API. Reads are bounded, abort on exit and refresh on focus with a cooldown; successful saves notify the mounted app, and a late older read cannot overwrite a newer save. No browser persistence is added. Studio copy remains English; Arabic/Urdu preferences select RTL layout. Customer-tool language and appearance remain separately configured.

The product-review suite uses real local services for saved light/dark preferences, desktop/mobile/RTL screen states, private/public review, independent Firefox, concurrency and retry recovery. See [product UI review](../../docs/design/product-ui-review.md) and [acceptance/open hosted and manual gates](../../docs/releases/DEV-PRODUCT-ACCEPTANCE.md). Mobbin's connected search refused access because a paid MCP plan is required; no Mobbin reference screenshots are claimed.

Auth forms provide independent password visibility controls and field-level validation without blocking password managers or paste. Errors focus the first invalid field. See [auth UX verification](../../docs/releases/DEV-AUTH-REDIRECTS.md) for actual checks and limits.
