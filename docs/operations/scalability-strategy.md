# Scalability strategy

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

Approved units: Vercel frontend/public assets; Railway NestJS backend and independent BullMQ workers; Supabase PostgreSQL/Auth/Storage; Redis coordination. Scale backend and workers independently with bounded total DB connections, per-workspace fairness and queue backpressure. Keep public runtime dependency graph isolated from Studio.

Use measured1000-concurrent-user workload before choosing replica/plan sizes. Observe DB pool wait/query latency, queue age, Redis memory, storage transfer, provider quotas and cost. Scale only after locating bottlenecks; do not add microservices or unbounded replicas. Graceful shutdown stops intake, drains bounded requests, cancels work and safely releases leases.

Supabase pooler and Prisma compatibility, cross-provider region latency, Redis persistence/eviction, backup/PITR plan, Vercel/Railway/Supabase usage/egress fees and provider limits require architecture verification. Prior Render/R2 estimates cannot be used for procurement. No services are provisioned and no capacity is verified.
