# Supabase security boundaries

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

NestJS verifies Supabase access tokens using the documented verifier/JWKS for the exact project/issuer/audience/signing algorithm, expiry and subject; reject malformed/expired/wrong-project tokens. Recheck workspace membership and resource permission server-side. Key rotation and revoked/disabled users require explicit freshness rules; sensitive approval/publishing requires recent auth. JWT validity alone is not tenant authorization.

Prisma uses server database credentials, not automatic caller claims. Use explicit tenant-scoped repositories, composite tenant FKs and a restricted non-owner/non-BYPASSRLS application role. If transaction-local context drives RLS, set it within every scoped transaction and verify pooling does not leak it. FORCE RLS where appropriate; migrations/admin use separate unavailable-to-app credentials. The Supabase service role bypasses protections and must never enter browser bundles, public runtime, logs or client environment variables.

Use Supabase Auth-managed auth.users as identity authority. Application profile/membership rows reference its UUID; do not implement a parallel password/session database. Auth schema is provider-managed. Reconcile prior logical auth-table specifications before migrations, which remain prohibited now.

Business documents use private Supabase Storage buckets; server verifies tenant object ownership before issuing short-lived signed upload/download access. Random paths and short expiry supplement authorization. Scan/quarantine before parsing. Do not expose service-role keys or private signed URLs via public caching.

Headers/CSP/CORS/CSRF rules must distinguish Studio and intentionally embeddable public runtime. Restrict postMessage origin/source/type/nonce; avoid blanket frame-denial on authorized widget routes. Redact tokens, signed URLs, PII and prices in logs/traces/Sentry. Verify cache isolation, supply-chain scanning and distributed abuse controls; no security control is claimed implemented.
