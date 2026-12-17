# Caching strategy

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

Cache immutable public assets/configurations by approved version/checksum; active publication pointer remains revalidated/no-store until a measured invalidation protocol is approved. Drafts, preview tokens, leads and private tenant configuration are never shared-public cached. Private cache keys include workspace, authorization scope, resource version and locale where presentation differs; membership/revocation changes invalidate. Never rely on cache keys instead of authorization. TTL/entry/byte bounds and eviction are required. Test two-tenant sentinel isolation, stale publication, unpublish and role changes. AI provider prompt caching is allowed only with approved privacy handling. Supabase signed URLs expire and must not enter public CDN caches.
