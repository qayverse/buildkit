# Preview, publication and distribution

Status: proposed specification; approval pending. No implementation exists.

## Lifecycle
Draft -> validation -> immutable version -> business approval -> publication. Editing after freeze creates a new draft. Approval records exact full checksum, version ID, actor and timestamp. Mutation invalidates prior approval by creating another version, never changing the approved bytes. Archive is a widget flag that blocks new publication; unpublish atomically disables active pointer. Rollback selects an older still-approved compatible version and creates a new publication generation/event; recheck permission and current safety constraints.

Publish request includes versionId, approvalId and expectedGeneration. Prepare immutable projection artifact first; in one transaction lock widget/publication, verify tenant, checksum, current permission and engine support, update pointer/generation and add audit/outbox. Concurrent publication loses with 409. Orphan artifacts from failed commits are garbage-collected after 24h. Delivery reads one pointer then pins version for the session; updates never mix input schema and calculations.

## Secure previews
Freeze exact draft revision as immutable test snapshot, separate from business-approved versions. Token: 256-bit random secret, SHA-256 stored, expiry default 24h/max 7d, revocable, version-bound, optional password/invite requirement later. Put token in URL fragment, exchange for short-lived scoped bearer held in memory; remove fragment and set Referrer-Policy:no-referrer. Do not put token in analytics, logs or cache keys. Revalidate expiry/revocation per preview request; private no-store. Preview-scoped APIs reject production lead/quote/integration actions; show in-memory sample receipts and discard them on exit. Exclude production analytics, usage, notifications and leads. Screenshots can still leak information; preview is access control, not DRM.

## Client review and business approval

FR-17 uses a frozen version, a scoped invitation and verified client identity. A preview token alone grants no approval rights. Bind the client response to version ID, full checksum, terms version and time. Keep it separate from internal publication authority. Invalidate outstanding invitations on replacement or revocation. Invite transport and retention remain open until FR-17 is scheduled.

## Distribution and caching
Stable opaque slug at /w/{slug}; QR encodes that URL, not a private token. Immutable version artifacts keyed by public checksum; active pointer resolved through no-store API for MVP so unpublish takes effect on next request. Assets are immutable max-age 1 year; no confidential data enters CDN. Open clients may retain already received data; fresh submissions require current generation and active publication. Do not promise remote deletion of delivered public bytes.

Iframe hosted on a separate origin from Studio, with sandbox permissions limited to required scripts/forms. Frame CSP frame-ancestors uses approved business origins or intentionally public embedding policy. Runtime CSP disallows inline script/eval, restricts connect-src and approved images. postMessage handshake binds exact parent origin, event.source, nonce and versioned message type; allow bounded height and ready events only, never secrets. Parent clamps height. No top navigation; user clicks open permitted external actions with safe rel attributes.

Future JS SDK only creates the iframe and validated resize bridge, never injects tenant HTML into host DOM. Custom domains require ownership verification, TLS, origin allowlist and lifecycle monitoring before enabling. Platform integrations and native plugins are deferred.

Calculate against the pinned version outside the transaction. Before writing a new quote, lock the publication row and recheck active status, version and generation. Commit the receipt and side effects atomically. For a matching authorized retry, return the original receipt without calculating again. If configuration changed, return 409 VERSION_CHANGED and show recalculated result for reconfirmation; no silent price switch. Notifications use outbox and do not decide transaction success.
