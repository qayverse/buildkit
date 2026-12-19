# Future work backlog

Owner-approved deferrals from BE-11. Both items are P1 future improvements and do not block the accepted BE-11 local scope. This records postponement, not authorization to implement or delete data. BE-12 requires a separate instruction.

## FUT-001 / P1 / Analytics retention policy and cleanup

Status: postponed by the owner.

Purpose: control storage growth and define how long raw visitor analytics remain stored. Confirm the retention duration before implementation; 90 days was a proposal, not an approved deletion policy.

Acceptance criteria:

- Obtain explicit approval for the duration and cleanup behavior before deleting existing records.
- Limit cleanup to expired visitor analytics; preserve leads, notes, quotes and financial records.
- Use bounded, tenant-safe cleanup with an audit trail and tests covering cutoffs, authorization and preserved records.

## FUT-002 / P1 / Trusted visitor-country attribution

Status: postponed by the owner.

Purpose: populate country reports from an approved hosting/proxy source. Country remains `unknown` while this integration is deferred.

Acceptance criteria:

- Approve a simple trusted country-code source and keep any authentication secret server-side.
- Ignore forged or unavailable country claims and retain the `unknown` fallback; avoid storing raw IP addresses for this feature.
- Verify ingestion and country aggregation with trusted, forged and missing-source cases.

## BE-11 handoff

The owner accepted closure of the verified local BE-11 core with these two explicit deferrals. Hosted Supabase/email verification remains separately deferred. Preserve the simple existing implementation and do not start BE-12 automatically.
