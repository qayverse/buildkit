# BuildKit Studio

Next.js UI foundation for BuildKit. Current routes:

- `/` — workspace dashboard with clearly marked sample data
- `/sign-in` — Supabase account access, disabled when configuration is incomplete
- `/create` — resumable local setup, also available at `/onboarding`. Drafts and business details stay in browser storage. Use example data.

Run from the repository root with `pnpm dev:studio`. Check with `pnpm lint:studio`, `pnpm typecheck:studio`, and `pnpm build:studio`.

Read [the UI/UX implementation plan](../../docs/design/ui-ux-implementation-plan.md), [feature handoff](../../docs/product/project-handoff.md), and [ADR-008](../../docs/architecture/decisions/ADR-008-approved-core-stack.md). Do not treat these previews as authenticated, cloud-synced, published or production-ready features.

Use the shared [Dropdown](src/app/dropdown.tsx) for single selections. Use compact mode for toolbar filters and the visible label for form fields. Supply distinct nonempty option labels. Verify Enter, arrow keys, Escape and focus return for each new use. The sign-in screen links to the local workspace separately from authenticated membership data.

## UI-02 account access

Copy .env.example to .env.local in apps/studio. Supply exact origins without trailing slashes, HTTPS outside loopback, and the Supabase project URL and sb_publishable_ key. Never use a service role. Match the Studio hostname and port in the browser. Configure the API independently for the same issuer, JWKS and database. Restart Studio after changing settings.

Enable email confirmations. Include {{ .Token }} in both Confirm signup and Reset password email templates using 6–10 digit codes. Enable Google in Supabase, register the provider callback with Google and allow the exact Studio /auth/callback URL in Supabase. See [templates](https://supabase.com/docs/guides/auth/auth-email-templates) and [Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

POST /auth accepts same-origin JSON up to 4 KiB. The server manages HttpOnly cookies and OAuth PKCE. Codes are entered on the form. New passwords require 12–128 characters. Recovery uses an isolated session and requests global sign-out after update. Normal logout targets the current session. Already issued tokens may remain valid until expiry. Redact credentials, cookies and callback queries at every logging layer. Keep these routes out of shared caches.

The account view checks Supabase and GET /api/v1/auth/session on entry, return to the tab and every minute while visible. Only active memberships are shown. Workspace actions still require independent server authorization. No automatic draft import or database changes. To disable access, remove configuration and restart Studio. Revoke outstanding sessions separately.

After pnpm build:studio run pnpm --filter studio exec playwright test --config playwright.auth.config.ts from the root. Ports 3091 and 3092 must be free. This runs the SDK against loopback contract fixtures. Run the default suite separately. Before release verify email delivery, expired and reused codes, OAuth cancellation and consent, concurrent refresh, account disablement, tenant separation and sign-out with a real test project. Check rate limits and abuse controls, real database permissions and access logs before exposing routes publicly.
