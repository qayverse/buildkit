# Frontend release verification

This record covers the Studio frontend through UI-14 at commit `4f6b31c`. Live API integration is deferred by the owner. The release remains blocked on the hosted checks below.

## Local evidence

| Check                              | Actual result                                                                                              |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `pnpm lint:studio`                 | Passed                                                                                                     |
| `pnpm typecheck:studio`            | Passed                                                                                                     |
| Chrome production Playwright suite | 42 passed in 54.0 seconds                                                                                  |
| Authentication integration suite   | 13 passed in 15.0 seconds                                                                                  |
| `pnpm audit --prod --json`         | Zero reported vulnerabilities across 289 production dependencies                                           |
| Firefox critical browser suite     | 7 passed in 15.9 seconds                                                                                   |
| WebKit critical browser suite      | 7 passed in 16.2 seconds                                                                                   |
| Verification script syntax         | node --check passed. Aggregate script was not rerun because its individual checks were executed separately |
| Production build                   | Verified in the UI-14 delivery against the same application commit                                         |
| Emitted JavaScript baseline        | 51 `.next/static/chunks` JavaScript files, 1,295,871 bytes uncompressed                                    |

Browser tests use installed Chrome and local production servers. Auth tests use local identity fixtures. AI, billing and admin contract tests use controlled responses. These runs verify frontend behavior and failure handling. They do not verify a real identity provider, payment provider or production authorization.

The JavaScript measurement sums every emitted chunk, including optional routes. It does not measure a customer's cold-load transfer, widget isolation, LCP, INP or CLS. The proposed 150 KB compressed widget budget remains unverified. Performance release approval requires those measurements against representative published widgets.

## Repeating the frontend checks

Run `node scripts/verify-studio.mjs` from the repository root with dependencies and Chrome installed. It stops on the first failure and runs lint, types, production build, browser journeys, auth fixtures and the production dependency audit. `STUDIO_BROWSER` can select an installed Playwright browser channel.

For Firefox and WebKit, unset `STUDIO_BROWSER` and run the critical regression selection with `pnpm --filter studio exec playwright test ui-06 ui-10 ui-14 --browser=firefox` and then `--browser=webkit`.

## Required hosted verification

- Connect Supabase and PostgreSQL, apply reviewed migrations and verify rollback against a disposable database.
- Complete authenticated owner, editor, viewer and customer journeys with independent identities and two tenants. Verify denied reads and writes against real services.
- Verify server-side pricing, invalid inputs, stale revisions, transactions, race handling and idempotency.
- Verify provider failures, quotas, cancellation, retries, file extraction and AI proposal validation with real integrations.
- Verify independent publication approval, private data projection, preview token expiry, revocation and public rollback.
- Verify billing signatures, reordered webhooks, checkout recovery and server entitlement transitions in the provider sandbox.
- Verify administrator MFA, explicit support scope, audit durability and suspension recovery on the server.
- Verify all supported languages, including business content and result messages, with language reviewers. Complete manual Narrator listening and keyboard checks.
- Measure public widget bundle transfer, memory, performance and resource cleanup. Run the agreed load workload before approving budgets.
- Exercise backup restoration, database recovery, notification retention and private-data deletion.
- Execute this verification in CI after secrets, database services and provider fixtures are configured. CI evidence and deployment approval remain pending.

## Local rollback and data

Each phase is committed separately on `frontend` and merged into local `main`. Roll back a faulty frontend phase with a reviewed revert commit, preserving later data compatibility. Browser workspace data and customer requests are separate local records. Export browser data before changing storage formats. Local exports contain personal or business data and require private handling.

No deployment is recorded by this verification phase.
