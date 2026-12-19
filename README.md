# BuildKit

BuildKit is a planned multi-tenant, AI-assisted, no-code builder for interactive business applications. Guided templates and business discovery should let nontechnical owners create calculators, estimates, quotations, recommendations, configurators, assessments and other tools.

**Status: Studio dashboard and onboarding API integration.** `apps/studio` uses Supabase account access and the existing NestJS APIs for workspace selection/creation, real dashboard summaries, saved tools, business profiles and database-backed onboarding progress and draft completion. Configure Studio and API for the same Supabase project. The isolated browser-only sample experience is available at `/preview`; it is never imported into an account automatically. This does not establish hosted end-to-end or production readiness. See the [Studio setup](apps/studio/README.md), [integration verification](docs/testing/studio-api-integration.md), [architecture index](docs/architecture/README.md) and [review](docs/architecture/architecture-review.md).

Start with [AGENTS.md](AGENTS.md), the [project handoff and complete scope map](docs/product/project-handoff.md), the [documentation index](docs/README.md) and [project status](docs/product/project-status.md). Contributors follow [CONTRIBUTING.md](CONTRIBUTING.md); security concerns follow [SECURITY.md](SECURITY.md).

For local versus Railway variables and the actual delivery worker command, use the [API environment file map](apps/api/ENVIRONMENT.md). Do not import every local env file into a Railway service.

All creation methods are intended to converge on a versioned widget schema. Published business logic must be deterministic and business-approved; AI is an authoring aid.

The pnpm workspace now provides `pnpm dev:studio`, `pnpm lint:studio`, `pnpm typecheck:studio` and `pnpm build:studio`. Review Markdown links, policy consistency, secret hygiene and `git status --short` / `git diff --check`. Untracked files must also be inspected directly. UI checks do not prove end-to-end product behavior.

No open-source license has been selected or granted. Ownership and licensing terms remain pending the project owner's decision.
