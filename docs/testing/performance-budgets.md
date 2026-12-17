# Performance budgets

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

| Metric | Proposed target | Measurement |
| --- | --- | --- |
| LCP | <=2.5s | mobile representative page; field p75 when sufficient data |
| INP | <=200ms | field p75; scripted interactions supplement laboratory evidence |
| CLS | <=0.1 | field p75 and lab loading/interaction scenarios |
| Local calculator | p95<=100ms | representative typed DAGs, worker overhead included |
| Standard synchronous API | p95<=500ms | backend request duration, report network separately |
| Simple public widget initial compressed JS | <=150 KB (150,000 bytes) | cold-load transferred JS; excludes later optional modules but reports them separately |
| Lighthouse performance | >=90 | representative widget, pinned tool/profile, median of5 runs |
| Initial load |1000 concurrent public users | k6 session workload; report requests/s and think time |
| Monthly availability |99.9% | rolling30-day valid requests, server failures counted |
| Accessibility | WCAG2.2 AA | axe-core plus keyboard/screen-reader/manual checks |
| Published deterministic AI calls |0 | provider-call instrumentation assertions |

Targets are not achieved results. Record initial bundle baseline; block >10% growth or any budget breach without review, even when a larger baseline is still under a cap. A p95 latency increase>10% on equivalent workload needs investigation; rerun noisy measurements before classifying regression. Do not hide slow endpoints in aggregate averages.
