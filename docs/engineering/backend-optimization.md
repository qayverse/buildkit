# Backend optimization

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

NestJS endpoints enforce bounded body/page sizes, cursor pagination, field selection, efficient serialization and appropriate compression. Batch independent reads, deduplicate requests, avoid unbounded retrieval and N+1 round trips. Use deadlines, bounded retries, idempotency, concurrency caps, backpressure and graceful shutdown. Long AI/extraction/notification/aggregation work goes to BullMQ workers. Distributed operation-sensitive rate limits are required; see [policy](../security/rate-limiting-policy.md). Keep business transactions short; no provider call while holding DB locks.
