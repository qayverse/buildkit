# Controlled AI authoring

Status: proposed specification; approval pending. No implementation exists.

## Pipeline and authority
Approved implementation adapters use Vercel AI SDK and support Groq, Gemini, OpenAI and Anthropic Claude. Exact models and fallback routes require capability/privacy/cost validation; [AI efficiency](../engineering/ai-efficiency.md) governs usage. Use one selected model per request. No provider fan-out.
Intent classification -> deterministic template candidate selection -> clarification of missing facts -> minimal context assembly -> structured proposal -> schema/type/reference/privacy/budget validation -> sample evaluation -> human diff review -> draft only. Document extraction follows its own isolated pipeline. AI may propose expressions and test cases but cannot authorize, approve pricing, publish, change membership/billing or run code.

Provider interface: generate({task,promptVersion,schemaVersion,modelId,input,tokenBudget,deadline,privacyClass}) -> {proposal,usage,finishReason,providerRequestId}. Provider adapter maps errors to retryable/terminal categories. Store input hash and prompt/model versions, redact sensitive input from normal logs. Structured outputs constrain shape, not correctness; deterministic validators remain authoritative. [Provider structured-output guidance](https://developers.openai.com/api/docs/guides/structured-outputs).

Proposals are bounded edits {baseRevision,operations:[{path,op,value}],explanations,ambiguities,fixtures}. Allowlist editable config paths; prohibit ownership, approvals, publication, secrets and arbitrary action destinations. Require expected revision; stale proposal is rebased only by explicit user review. No autonomous tools or network fetching based on model text.

## Budget and failure policy
Initial proposed limits: 20k input tokens, 4k output tokens, 30s provider timeout, max 2 repair attempts within a 90s job deadline; 2 concurrent jobs per workspace, 50 jobs/day default entitlement and hard monthly spending cap. Reserve estimated usage transactionally; settle actual token counts once; release unused reservation. Report costs by provider/model/prompt version/workspace. Reject jobs when quota unavailable; never silently change subscription.

Share one budget across retries, repairs and authorized fallback calls. Allow at most three provider calls total per job, including the initial call. Retry transient 429/5xx at most 2 times with jittered 1s/4s backoff within deadline; no retry for refusal, invalid input or privacy restriction. Repairs receive validator codes and minimal paths, not secrets. Failed validation leaves existing draft unchanged. Outage fallback is manual/template creation; published widgets have zero AI dependency.

## Model selection and privacy
Support all four approved provider adapters; select exact models and active routing with held-out evaluation, latency and token-cost measurements. No model/version is approved yet. Cross-provider fallback is disabled unless its privacy, capability and budget requirements are explicitly approved. Send only necessary tenant-authorized data; strip credentials/PII where not required. Separate uploaded text from system instructions; treat instruction-like text as data. Provider retention/residency terms and legal basis require owner review.

## Evaluation
Version dataset of at least 100 synthetic/redacted cases: intent ambiguity, missing units, contradictory rates, malicious document instructions, unknown refs, hallucinated rates, currency confusion, edits conflicting with revisions and provider failures. Metrics: schema pass, semantic pass, independent fixture correctness, clarification precision, cost and latency. Release target: zero unauthorized operations and zero silently fabricated pricing in the suite; numerical proposals still require human approval even when tests pass. Track regressions per prompt/model version.
