# Reliability, capacity and observability

Status: proposed architecture; owner approval pending. Targets are not measured results.

## Proposed objectives
Use [performance budgets](../testing/performance-budgets.md) for availability, interaction, bundle and request targets. Report Studio and public availability separately. Count server failures and provider-caused outages. For supported MVP evaluations, additionally target origin p95 below 300 ms and p99 below 1 s. Target 95% of supported non-OCR documents within two minutes. Validate against the [test workload](../testing/performance-testing.md).

The amendment adds the mandatory initial 1000-concurrent-public-user test scenario and the authoritative [performance budgets](../testing/performance-budgets.md). Earlier traffic assumptions below are planning context, not replacements for that test. Initial capacity assumption:100 workspaces,10k monthly widget sessions,10 requests/s sustained/50 burst,5 concurrent document jobs globally,2 AI jobs/tenant. Growth:1k workspaces,1m sessions,100 requests/s; larger:10k workspaces,10m sessions,1000 requests/s. These are test scenarios, not forecasts. Before each tier scale, measure database CPU/pool wait, queue age, artifact size and tenant fairness.

## Backpressure and resilience
Per-workspace pending jobs max20; global queued jobs max1000 initial; reject new work429/503 before exhausting storage/memory. Fair worker selection and per-tenant concurrency prevent noisy neighbors. At-least-once jobs, bounded retries, durable dead-letter status after max attempts; manual replay creates a new attempt with same business dedupe key. Timeouts: API10s general, evaluation1s hard, AI30s provider, extraction60s; cancellation propagates and temp files cleaned. Circuit open provider calls after5 failures/30s, probe after30s; optional AI outage cannot affect live widgets.

CDN caches only immutable public assets. Private authoring/preview no-store. Active publication pointer no-store initially; never cache lead/quote responses. Query plans require scoped keyset indexes, bounded result sizes and no N+1 loops. Debounce/cancel browser requests and clean event listeners/workers on unmount.

## Telemetry
OpenTelemetry traces propagate request/job IDs; metrics for latency/error/timeout, evaluation budget rejection, publication conflict, queue depth/age, provider token cost, DB pool wait, outbox delay and failed webhook processing. Do not put workspace IDs in unbounded metric labels; use controlled logs for investigation. Sentry redacts payloads and disables session replay by default. Logs retain30d, security audit1yr proposed; no raw PII/rate/prompt/token logging.

Alert on fast/slow error-budget burn, queue oldest>5min, outbox>1min, repeated stalled BullMQ jobs, database saturation>80% and cost80/100% caps. Assign named on-call before production; dashboard alone is not incident response. Incident runbook: assess public impact, contain, preserve safe evidence, rollback compatible release or suspend affected publication, recover, verify and record corrective actions.
