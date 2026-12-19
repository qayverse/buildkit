# Approved technology stack v1.1

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

The product owner explicitly approved this stack in the supplied amendment. It supersedes earlier recommendations; changes require explicit product-owner approval. Approval selects technologies, not exact versions, provider plans or deployment authorization.

| Area | Approved technologies |
| --- | --- |
| Architecture | Modular monolith; independently executable background workers; strict TypeScript |
| Applications | Next.js App Router and React Studio; NestJS backend; independent public widget runtime |
| Data and identity | Supabase PostgreSQL, Prisma ORM, Supabase Auth, Supabase Storage |
| Jobs and transport | Redis, BullMQ, REST APIs and OpenAPI |
| Workspace tooling | pnpm, Turborepo |
| UI | Tailwind CSS, shadcn/ui, Radix UI, Lucide icons, Motion, React Hook Form, Zod, Zustand, TanStack Query; Recharts where required |
| Product engines | Versioned Universal Widget Schema, custom deterministic TypeScript Rules Engine, Universal Widget Renderer, Reusable Component Registry, Template Engine, Adaptive Discovery Engine |
| Numeric and locale | decimal.js; shared localization architecture; next-intl for Studio where appropriate |
| AI | Vercel AI SDK, provider-agnostic adapters for Groq, Gemini, OpenAI and Anthropic Claude; structured outputs |
| Documents | PDF.js, ExcelJS, CSV Parse; asynchronous document and AI processing |
| Verification | Vitest, Playwright, fast-check, Supertest, axe-core, k6, ESLint, Prettier, Gitleaks, Trivy |
| Delivery | Git, GitHub, GitHub Actions, Docker; Vercel frontend; Railway backend/workers |
| Services | Resend transactional email; Sentry and OpenTelemetry |
| Payments | Polar.sh, subsequently approved by the owner in BE-13; explicit local signed-event sandbox — [ADR-009](decisions/ADR-009-polar-billing.md) |
| Research | Mobbin for targeted professional UX research; existing paid-plan access limitation remains |

Conditional tools: Next.js Bundle Analyzer, Lighthouse CI, Web Vitals monitoring, TanStack Virtual, NestJS Throttler and Helmet. Introduce only for an identified requirement; no blanket installation.

## Integration constraints
NestJS owns domain REST endpoints, authorization and tenant-scoped persistence. Next.js server rendering may call authenticated backend APIs; it must not become an alternative business API bypassing NestJS. Supabase Auth tokens are verified at the backend; Prisma database connections do not inherit the caller's Supabase user/RLS context. See [Supabase security](../security/supabase-security.md).

Use private Supabase Storage buckets with signed bounded access. Redis supports BullMQ and distributed limit coordination; PostgreSQL remains authoritative for business records, idempotency and transactional outbox. Public runtime excludes Studio/editor, AI SDK, parsers and backend dependencies.

## Integration references

Use the [Supabase Prisma guide](https://supabase.com/docs/guides/database/prisma) and [connection options](https://supabase.com/docs/guides/database/connecting-to-postgres) when testing runtime pooling and migration access. Review [Supabase token verification](https://supabase.com/docs/guides/auth/jwts) at the NestJS boundary. Apply [BullMQ idempotency guidance](https://docs.bullmq.io/patterns/idempotent-jobs) to replayable operations.

## Pending verification
During a separately approved architecture follow-up, verify exact versions, peer ranges, Node support, Prisma/Supabase pool modes and transaction semantics, provider adapter structured-output support, licenses, maintenance, advisories, SBOM, regional service availability and current operating costs. No exact version or compatibility claim is made here. Preserve the no-install boundary. Existing previous-stack cost estimates are superseded.

See [accepted ADR-008](decisions/ADR-008-approved-core-stack.md). Better Auth, Clerk, Drizzle, pg-boss, standalone PostgreSQL hosting and Cloudflare R2 are not initial-stack choices.

