# Reviewed rate binding

Implemented endpoint: `POST /api/v1/workspaces/:workspaceId/rate-cards/jobs/:jobId/confirm`. Existing owner/admin/editor authorization and request/abuse limits apply. All IDs and writes are tenant-scoped.

Body: `rates` (1–500 validated rows, unique IDs), optional `widgetId`, and `widgetRevision` (positive integer, required with `widgetId`). Omit the tool fields for library-only confirmation. The connected Resources screen loads tools in bounded pages of 50 and requires explicit selection.

Exact normalized rate label/ID matches update option price deltas, which are additive amounts in the existing deterministic engine. One unrestricted rate can update an existing per-unit quantity price. Ambiguous, partial, quantity-restricted, formula and tiered mappings require manual review; no formula or multiplication semantics are inferred. Existing fees and unrelated options remain unchanged.

Confirmation, draft revision update, new unapproved immutable version and audit event occur in one transaction. A stale revision, archived tool, previously confirmed upload or newer confirmed card version returns 409; missing/foreign tools return 404. Invalid mappings return 400/RATE_BINDING_REVIEW_REQUIRED and roll back the confirmation. The client must load current data before retrying. Duplicate confirmation cannot create another version. Confirming existing uploads is not an automatic price-sync subscription.

The published version pointer is untouched. The new version must be reviewed and explicitly approved/published before anonymous customer calculations use its price. Studio publishing/approval requests retain their revision header requirement. No migration or automatic publication is included.
