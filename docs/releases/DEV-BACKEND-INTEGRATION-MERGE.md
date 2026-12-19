# Backend integration merge into development

Owner approved retaining the newer development Studio and merging necessary pending backend changes. The superseded dashboard/onboarding scaffold remains recoverable in backend commit c5da30a, which is a parent ancestor of this merge. Development retains its existing connected workspaces, tools, authentication, onboarding and role-aware screens; the old cloud/sample routes are not reintroduced.

Merged changes:

- Hosted Supabase Storage confirms NoSuchKey after a 400 HEAD response without hiding authentication or missing-bucket failures. The public CA certificate and hosted setup guidance accompany this fix.
- Reuse the pending origin check in the existing auth server module and mutation handlers: exact hosted origin, or HTTP localhost/127.0.0.1 on the configured port. Invalid configuration fails closed. Callback redirects preserve the validated browser host.
- Combine caller cancellation with the existing 10-second request timeout.
- Add the API environment file map and worker commands; private environment files and local credentials remain ignored. No migration, worker provisioning, paid provider request or deployment was performed.

## Validation

- Studio lint, TypeScript check and production build: passed.
- API TypeScript check: passed.
- Supabase storage HTTP regression: 5 passed.
- Production-build auth/transport browser regression with Edge: 20 passed, including local alias/wrong-port/foreign-origin rejection and callback host checks. Existing authorization, expired/forged session, outage, revision, input-boundary, keyboard, narrow-layout and axe checks remain.
- No database schema, deterministic rules, public widget runtime, dependency or visual component changes. Broader database journeys, hosted login/draft persistence, production performance and manual screen-reader checks were not rerun for this merge. Local fixture tests do not establish hosted readiness.
- Merge rollback is a code revert preserving database contents. The owner will push development separately.
