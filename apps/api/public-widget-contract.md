# Published widget analytics

POST /api/v1/public/widgets/:slug/evaluate and the quote submission endpoint accept an optional context with source (link, embed, qr or direct), device (desktop, tablet, mobile or unknown) and an optional signed geo proof. The API rejects extra keys. Legacy requests may omit context.

Only evaluation accepts the optional boolean firstEstimateAttempt. When recordAnalytics is true, this flag records a start and a valid estimate records a calculation independently of lead submission. Background evaluation must set recordAnalytics to false. Existing submission consent and version checks still apply.

Set WIDGET_GEO_SIGNING_KEY on both servers to verify country proofs. Missing or invalid proofs resolve to unknown. No migration is required. Deploy the API before updating widgets. To roll back, revert widget clients to the legacy payload first.

Run the public-widget-contract and customer-runtime specs to check old and new payloads, invalid analytics fields, consent and the public estimate journey.
