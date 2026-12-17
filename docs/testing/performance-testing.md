# Performance verification

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

Use pinned browser/tool versions, fixed synthetic config/rate fixtures and deployment region. Proposed lab profile: mid-tier Android-equivalent4x CPU slowdown, viewport390x844, 1.6Mbps down/750Kbps up/150ms RTT; also desktop and embedded host-page baselines. Test cold/warm cache and both RTL/LTR. State actual device and throttling method in evidence.

k6 scenario: ramp0->1000 concurrent public users over5min, hold15min, ramp down5min; each user loads widget, changes3 inputs with2–5s think time, evaluates, and a synthetic isolated subset submits test leads. Keep all test leads/analytics/notifications outside production. Report actual throughput, p50/p95/p99, errors, queue age, CPU/RSS, DB pools and Redis saturation. Add stress to find failure knee and at least2h endurance; verify bounded backpressure and recovery.

Use Lighthouse CI where relevant, bundle analysis, React profiling, field Web Vitals p75 with sample/window/segmentation, OpenTelemetry, query-plan/slow-query review, heap snapshots and repeat-navigation tests. No lab TBT score substitutes for field INP. Verify0 AI calls on public calculation. Profile privacy-safe data only.

Baseline and every material affected-feature comparison use identical fixture/environment. Gate changes using [budgets](performance-budgets.md); document command, revision, hardware/network, sample count, actual measurements, failures and remediation. Mark unexecuted/blocked checks explicitly; no application tests can run in this documentation-only repository.
