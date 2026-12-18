# BuildKit Studio

Next.js UI foundation for BuildKit. Current routes:

- `/` — workspace dashboard with clearly marked sample data
- `/sign-in` — Supabase account access, disabled when configuration is incomplete
- `/create` — resumable local tool creator. Drafts and business details stay in browser storage. Use example data.

Run from the repository root with `pnpm dev:studio`. Check with `pnpm lint:studio`, `pnpm typecheck:studio`, and `pnpm build:studio`.

Read [the UI/UX implementation plan](../../docs/design/ui-ux-implementation-plan.md), [feature handoff](../../docs/product/project-handoff.md), and [ADR-008](../../docs/architecture/decisions/ADR-008-approved-core-stack.md). Do not treat these previews as authenticated, cloud-synced, published or production-ready features.

Use the shared [Dropdown](src/app/dropdown.tsx) for single selections. Use compact mode for toolbar filters and the visible label for form fields. Supply distinct nonempty option labels. Verify Enter, arrow keys, Escape and focus return for each new use. The sign-in screen links to the local workspace separately from authenticated membership data.

## UI-02 account access

Copy .env.example to .env.local in apps/studio. Supply exact origins without trailing slashes, HTTPS outside loopback, and the Supabase project URL and sb_publishable_ key. Never use a service role. Match the Studio hostname and port in the browser. Configure the API independently for the same issuer, JWKS and database. Restart Studio after changing settings.

Enable email confirmations. Include {{ .Token }} in both Confirm signup and Reset password email templates using 6–10 digit codes. Enable Google in Supabase, register the provider callback with Google and allow the exact Studio /auth/callback URL in Supabase. See [templates](https://supabase.com/docs/guides/auth/auth-email-templates) and [Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

POST /auth accepts same-origin JSON up to 4 KiB. The server manages HttpOnly cookies and OAuth PKCE. Codes are entered on the form. New passwords require 12–128 characters. Recovery uses an isolated session and requests global sign-out after update. Normal logout targets the current session. Already issued tokens may remain valid until expiry. Redact credentials, cookies and callback queries at every logging layer. Keep these routes out of shared caches.

The account view checks Supabase and GET /api/v1/auth/session on entry, return to the tab and every minute while visible. Only active memberships are shown. Workspace actions still require independent server authorization. No automatic draft import or database changes. To disable access, remove configuration and restart Studio. Revoke outstanding sessions separately.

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

## Business setup (UI-03)

Open `/onboarding` for device-local setup. The dashboard opens the saved setup when one exists. `/create` still edits the earlier quick draft independently. Setup version 1 uses `buildkit.onboarding.v1` for progress. Completion stores a draft snapshot in the existing workspace, clears progress and hides example rows. Closing another tab with stale answers cannot overwrite the newer revision. A conflict pauses editing until reload. Reopening setup reuses saved business details for review. Changes to a new draft leave previous tools untouched.

For shared workspaces sign in and choose Open workspaces. The separate `/workspaces` view creates a workspace or opens an existing one. The server proxy permits only profile reads and the discovery list, create, resume, revisioned update and completion routes. This needs the parallel BE-03 NestJS implementation. Its completion endpoint stores the setup under `widget.config.onboardingAnswers.studio`. Template runtime pricing remains separate and must be reconciled before publication. No account answers are copied into the browser workspace. The server provides the ranking for connected setups. Locally the goal takes precedence, followed by industry and pricing fit. Selections remain editable.

The rate card accepts plain UTF-8 CSV, at most 64 KiB and 100 named rates. The header is `name,rate,fee`. Duplicate labels, formulas, quoted fields, nonpositive rates and negative fees are rejected. One selected row supplies editable inputs. Rows and file name persist with the setup, never the original file. UI-08 owns document ingestion. The draft calculator uses fixed hundredths with a single per-unit rate and fee, or a threshold. Currency identifies the unit and does not convert amounts. No publishing or customer messaging takes place.

Design references were the public [Crew flow on SaaSFrame](https://www.saasframe.io/flows/crew-onboarding-flow) for separating business details from questions and the [Fackt onboarding breakdown](https://fackt.io/free/onboarding) for delaying data entry until it matters. Studio keeps its own controls and visual language.

After a production build run `pnpm --filter studio exec playwright test ui-03` for device-local journeys. Verify a signed-in setup separately with BE-03 before release. Rolling back the UI requires no database changes. Preserve the versioned answers for restoration.

## Dashboard (UI-04)

Use the workspace directory after sign-in to open a tenant dashboard. BE-03 must supply the profile and discovery sessions. The server enforces membership. Studio also rejects mismatched workspace IDs before rendering. Switch through the workspace link in the sidebar. Search with Ctrl or Command + K. Open a draft for an isolated simulation or resume an unfinished setup.

Cards and chart buckets use inclusive UTC days and each record’s most recent update. Changing a record moves it between buckets. This is a snapshot of up to 20 recent sessions, not an event log or a visitor conversion funnel. The device dashboard excludes undated legacy drafts and examples from the chart. Read status is scoped to the workspace and browser tab. No billing plan is assumed. Subscription, visitor analytics and cross-device notification delivery need separate services.

[Typeform performance](https://help.typeform.com/hc/en-us/articles/360029614691-Understanding-your-Form-performance) informed period filtering. [Typeform Insights](https://help.typeform.com/hc/en-us/articles/52675884198164-How-to-analyze-your-Research-Flow-results-Insights) informed metric drill-down. BuildKit shows the records behind a selected interval.

Run the Studio production build then the Playwright UI-04 suite to cover a dated workspace, keyboard search, date boundaries, empty RTL layout, accessibility and mismatched tenant data. Verify the authenticated handoff against a local BE-03 API separately. The optional savedAt timestamp is backward compatible. Rollback needs no database change.

## Connected local onboarding verification

Build Studio, configure the backend local services using its FOUNDATION-LOCAL.md, then run `pnpm --filter studio exec playwright test --config playwright.connected.config.ts`. For separate worktrees set BUILDKIT_BACKEND_PATH to the backend apps/api directory. This starts an explicitly opted-in loopback auth fixture and real NestJS API on ports 3096 and 3095, with Studio on 3097. The fixture uses short-lived signed JWTs and the restricted local PostgreSQL role. Hosted credentials are not used. The browser test verifies workspace creation, onboarding, the stored tool, authoritative pricing and tenant denial. Servers stop with the test runner.
