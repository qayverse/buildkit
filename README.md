# BuildKit

BuildKit is a planned multi-tenant, AI-assisted, no-code builder for interactive business applications. Guided templates and business discovery should let nontechnical owners create calculators, estimates, quotations, recommendations, configurators, assessments and other tools.

**Status: UI/UX implementation started by explicit owner instruction.** `apps/studio` contains sign-in, dashboard and creation design previews. Onboarding saves local drafts and supports sample customer tests. Authentication, remote persistence, live analytics, publishing and billing are not connected. See the [UI/UX implementation plan](docs/design/ui-ux-implementation-plan.md), [architecture index](docs/architecture/README.md) and [review](docs/architecture/architecture-review.md). The core stack and ADR-008 are approved; other design details remain proposed.

Start with [AGENTS.md](AGENTS.md), the [project handoff and complete scope map](docs/product/project-handoff.md), the [documentation index](docs/README.md) and [project status](docs/product/project-status.md). Contributors follow [CONTRIBUTING.md](CONTRIBUTING.md); security concerns follow [SECURITY.md](SECURITY.md).

All creation methods are intended to converge on a versioned widget schema. Published business logic must be deterministic and business-approved; AI is an authoring aid.

The pnpm workspace now provides `pnpm dev:studio`, `pnpm lint:studio`, `pnpm typecheck:studio` and `pnpm build:studio`. Review Markdown links, policy consistency, secret hygiene and `git status --short` / `git diff --check`. Untracked files must also be inspected directly. UI checks do not prove end-to-end product behavior.

No open-source license has been selected or granted. Ownership and licensing terms remain pending the project owner's decision.


For local versus Railway variables and delivery worker commands, see the [API environment file map](apps/api/ENVIRONMENT.md). Never commit private env files.
