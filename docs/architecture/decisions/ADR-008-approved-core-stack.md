# ADR-008: Product-owner approved core stack v1.1

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

Decision status: **accepted**. Approval evidence: user-supplied stack amendment in this conversation, applied 2026-12-18. This is approval of the named stack only.

The authoritative inventory is [technology-stack.md](../technology-stack.md). Use Next.js/React on Vercel, a NestJS modular backend and executable workers on Railway, Supabase PostgreSQL/Auth/Storage, Prisma, Redis/BullMQ and pnpm/Turborepo. Adopt the listed UI, AI, document and verification tools at their relevant implementation steps.

## Supersession and cleanup
Consolidates and replaces the never-accepted ADR-005 stack/queue and ADR-007 hosting proposals, removed under the user's explicit obsolete-file cleanup instruction. Their Drizzle/Better Auth/pg-boss and Render/R2 recommendations are superseded. ADR-001 is aligned to the approved deployment boundary. Other detailed architectural proposals remain proposals unless explicitly covered by this amendment.

## Consequences
Additional backend and Redis deployments require coordination, observable queues, outbox dedupe and capacity budgets. Supabase identity does not automatically scope Prisma queries. Separate frontend/backend hosting requires explicit token transport, CORS/CSRF design and region latency measurement. Public renderer remains separate.

## Alternatives and verification
Previous simpler-stack recommendations were considered in earlier research; owner choice now governs. Do not substitute technologies to simplify implementation without approval. Exact versions, costs, licensing/security review and compatibility tests remain pending an authorized architecture follow-up; no dependencies or services are created.
