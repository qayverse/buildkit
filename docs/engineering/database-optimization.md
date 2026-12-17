# Database optimization

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

Use Prisma projections and explicit tenant predicates; inspect SQL/plans with PostgreSQL EXPLAIN and appropriate slow-query diagnostics using sanitized representative data. Add scoped composite indexes for measured filters/order; avoid redundant indexes and oversized transactions. Prefer analytics aggregates over repeated raw scans. Bound storage growth and retention. Verify Prisma and Supabase connection-pool modes, prepared statements, transaction-local context and separate migration connection requirements against exact versions. Compute total pool budget across backend/worker replicas. Never assume Supabase Auth applies user-specific RLS to Prisma sessions; use restricted roles, application authorization and verified defense-in-depth policies.
