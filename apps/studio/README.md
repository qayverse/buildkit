# BuildKit Studio

Next.js UI foundation for BuildKit. Current routes:

- `/` — authenticated workspace dashboard with API overview metrics, paginated saved tools, template catalogue, business profile and usage
- `/sign-in` — Supabase account access, disabled when configuration is incomplete
- `/create` — database-backed resumable setup, also available at `/onboarding`. Changes are saved after 900 ms without input; leaving through a page link flushes pending progress. Final Save draft creates a database widget through the existing atomic onboarding endpoint.
- `/preview`, `/preview/create`, `/preview/onboarding` — isolated sample dashboard and browser-only drafts. These are never uploaded to an account automatically.

Page entry is guarded by `src/proxy.ts` (the installed Next.js version uses the Proxy convention). `/`, `/create` and `/onboarding` redirect missing/invalid sessions and backend account denials to `/sign-in` at the configured Studio origin before rendering. The guard verifies Supabase identity with `getUser`, forwards refreshed cookies to both the page request and browser, and verifies backend account access. Cookie presence alone is never accepted. Verification outages return a private no-store 503 with Retry-After and preserve the session for retry. The API transport retains JSON 401/403 responses; NestJS still authorizes each workspace operation. Sign-in, OAuth callbacks, assets and explicit sample previews are excluded to avoid redirect loops. See [Supabase SSR guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs).

Run from the repository root with `pnpm dev:studio`. Check with `pnpm lint:studio`, `pnpm typecheck:studio`, and `pnpm build:studio`.

Read [the UI/UX implementation plan](../../docs/design/ui-ux-implementation-plan.md), [feature handoff](../../docs/product/project-handoff.md), and [ADR-008](../../docs/architecture/decisions/ADR-008-approved-core-stack.md). Sample routes remain unauthenticated browser-only previews. Connected routes require working account, API and database configuration; saved drafts are not published automatically.

Use the shared [Dropdown](src/app/dropdown.tsx) for single selections. Use compact mode for toolbar filters and the visible label for form fields. Supply distinct nonempty option labels. Verify Enter, arrow keys, Escape and focus return for each new use. The connected workspace selector uses native select options keyed by membership workspace ID, including the slug to distinguish duplicate names.

## Local Studio with Railway API

In `apps/studio/.env.local`, set `BUILDKIT_API_URL=https://YOUR-BACKEND.up.railway.app` (origin only; no trailing slash, `/api/v1`, or `:8080`). Use `STUDIO_ORIGIN=http://localhost:3000` when opening that exact address, or `http://127.0.0.1:3000` when opening the numeric host. Keep Supabase project URL and publishable key configured for the same project as the backend. Never use a Supabase service-role key in Studio. Restart `pnpm dev:studio` after changes.

Railway's `*.railway.internal` hostname is for services in the same Railway project/environment; it cannot connect a laptop or browser. Generate/copy the backend's public domain under service Settings → Networking → Public Networking. Target port 8080 is Railway's upstream port; the application must listen on that port via PORT. External HTTPS uses the standard public URL.

Sign in at `/sign-in`, then Continue to workspace. New accounts can create a workspace. The URL keeps the selected workspace and, during setup, the discovery session ID, so reloading resumes the same database record. Owner/admin/editor roles may create; analysts can view. Revision conflicts and uncertain writes pause autosave and preserve the visible edits; Reload saved version explicitly discards unsaved screen edits. Expired setups are not silently overwritten. No generated pricing or business rules are published by saving.

Studio sends same-origin requests to `/api/backend/...`; the server reads HttpOnly auth cookies and forwards only allowlisted paths/methods to NestJS. It bounds request bodies (16 KiB), upstream responses (2 MiB), and upstream calls (10 seconds); propagates ETag, Retry-After and request IDs; uses no-store responses; forwards If-Match; and retains backend tenant authorization and rate limits. Do not configure a NEXT_PUBLIC API token or place database credentials in the frontend.

Run the existing preview regression suite and account suite separately, then `pnpm --filter studio exec playwright test --config playwright.cloud.config.ts` after a production build. The cloud suite uses the real Next proxy and Supabase SDK against a loopback contract fixture; it does not verify a hosted database. See [verification strategy and results](../../docs/testing/studio-api-integration.md).

## UI-02 account access

Copy .env.example to .env.local in apps/studio. Supply origins without trailing slashes, HTTPS outside loopback, and the Supabase project URL and sb_publishable_ key. Never use a service role. Hosted origins require an exact match; for a configured HTTP loopback origin, localhost and 127.0.0.1 are both allowed on that same port only. OAuth callbacks preserve the validated browser Host so host-bound PKCE cookies survive the round trip. Configure the API independently for the same issuer, JWKS and database. Restart Studio after changing settings. See the [API/worker environment map](../api/ENVIRONMENT.md) for Railway imports.

Enable email confirmations. Include {{ .Token }} in both Confirm signup and Reset password email templates using 6–10 digit codes. Enable Google in Supabase, register the provider callback with Google and allow the exact Studio /auth/callback URL in Supabase. See [templates](https://supabase.com/docs/guides/auth/auth-email-templates) and [Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

POST /auth accepts same-origin JSON up to 4 KiB. The server manages HttpOnly cookies and OAuth PKCE. Codes are entered on the form. New passwords require 12–128 characters. Recovery uses an isolated session and requests global sign-out after update. Normal logout targets the current session. Already issued tokens may remain valid until expiry. Redact credentials, cookies and callback queries at every logging layer. Keep these routes out of shared caches.

The account view checks Supabase and GET /api/v1/auth/session on entry, return to the tab and every minute while visible. Only active memberships are shown. Workspace actions require independent server authorization. Existing browser drafts are not imported. Connected onboarding explicitly writes discovery progress and creates a draft when saved. To disable access, remove configuration and restart Studio. Revoke outstanding sessions separately.

After pnpm build:studio run pnpm --filter studio exec playwright test --config playwright.auth.config.ts from the root. Ports 3091 and 3092 must be free. This runs the SDK against loopback contract fixtures. Run the default suite separately. Before release verify email delivery, expired and reused codes, OAuth cancellation and consent, concurrent refresh, account disablement, tenant separation and sign-out with a real test project. Check rate limits and abuse controls, real database permissions and access logs before exposing routes publicly.

### Later setup for a hosted test project

1. Open the [Supabase dashboard](https://supabase.com/dashboard). In the project Connect dialog, copy the Project URL and publishable key. The same project must supply API identity and Studio identity. See [API keys](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys).
2. Use [Studio variables](.env.example) in apps/studio/.env.local. For the preview on port 3012 set STUDIO_ORIGIN to http://127.0.0.1:3012 and BUILDKIT_API_URL to http://127.0.0.1:3001. Set SUPABASE_URL to the project origin and SUPABASE_PUBLISHABLE_KEY to the sb_publishable_ value. Use the exact host shown in the browser.
3. Under Authentication → URL Configuration, set the test Site URL to the Studio origin and allow http://127.0.0.1:3012/auth/callback. For another port change both values. Keep production and test environments separate. [Redirect rules](https://supabase.com/docs/guides/auth/redirect-urls)
4. Under Authentication → Providers, enable Email and require confirmation. Configure the two email templates above. The built-in mailer is limited to project team addresses. Set up [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) before testing other inboxes.
5. For Google, create a Web application OAuth client in Google Cloud → Google Auth Platform → Clients. Use the provider callback from Supabase Authentication → Providers → Google as the Google authorized redirect URI (normally https://PROJECT_REF.supabase.co/auth/v1/callback). Paste the client ID and secret into the Supabase Google settings only. The Studio callback in step 3 is a separate redirect.
6. Supply [API variables](../api/.env.example) to the API process. Use PORT=3001 and match CORS_ALLOWED_ORIGINS to the Studio origin. Set SUPABASE_URL and omit placeholder issuer and JWKS overrides to derive them automatically. The audience defaults to authenticated. Confirm [JWT signing keys](https://supabase.com/docs/guides/auth/signing-keys) use ES256 or RS256.
7. For DATABASE_URL start with Connect → [Postgres connection string](https://supabase.com/docs/guides/database/connecting-to-postgres). Use the direct or session pooler address with a restricted application role and its own password. Keep it on the API server. A fresh database also needs the [application schema](../api/prisma/schema.prisma), grants and tenant policies reviewed and provisioned separately. Auth users alone do not create these tables. No live migrations are part of this checklist.

Local tests use their own loopback settings. Never paste database passwords, OAuth secrets or service-role keys in chat, source files or browser configuration.
