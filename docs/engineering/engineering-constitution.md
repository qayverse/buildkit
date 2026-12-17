# Engineering constitution

Mandatory requirements for every future development task. [AGENTS.md](../../AGENTS.md) summarizes these rules; their full wording is preserved below. Supporting policies provide execution guidance. These requirements do not authorize work beyond the approved phase.

### Rule 01 — Understand before implementing

Before changing code:

- Read AGENTS.md and relevant architecture documentation.
- Inspect the existing repository and implementation.
- Understand the feature requirements and acceptance criteria.
- Identify existing components, utilities, hooks, services, types, and patterns that can be reused.
- Identify dependencies, affected modules, and potential regression risks.
- Establish a baseline using relevant existing tests.
- Produce a focused implementation plan.

Never assume that a component or capability does not exist without inspecting the repository.

### Rule 02 — Reuse-first engineering

Prioritize existing, tested implementations over creating duplicates.

Reuse shared UI components, design tokens, utilities, validation schemas, hooks, types, services, and domain logic.

Maintain a single source of truth for business rules and shared contracts.

Follow DRY, KISS, separation of concerns, and appropriate SOLID principles.

Avoid premature abstraction, unnecessary wrappers, excessive inheritance, speculative architecture, and overengineering.

Create reusable abstractions when they represent genuine shared behavior.

Do not duplicate code merely to complete a task faster.

### Rule 03 — Professional code quality

Write readable, maintainable, strongly typed, modular, production-quality code.

Use descriptive names and consistent conventions.

Keep functions and modules focused on clear responsibilities.

Avoid magic values, unnecessary complexity, dead code, unused dependencies, debugging artifacts, and hidden side effects.

Do not use unsafe type assertions, disabled type checking, or ignored lint errors to conceal implementation problems.

Comments should explain important decisions and non-obvious behavior rather than restating the code.

Prefer explicit contracts and predictable behavior.

### Rule 04 — Scope isolation and regression prevention

Implement only the requested feature and necessary supporting changes.

Do not modify unrelated features, rewrite unrelated modules, or introduce unsolicited redesigns.

Preserve existing public contracts and expected behavior unless a breaking change has been explicitly approved.

Identify shared dependencies before modifying reusable code.

When a shared component must change, test its existing consumers.

Never remove existing functionality to make a new feature easier to implement.

Document any unavoidable cross-module impact.

Do not overwrite unrelated user changes in the working tree.

### Rule 05 — Complete end-to-end implementation

Every approved feature must be implemented across all relevant layers.

Consider:

- User interface.
- Domain logic.
- API contracts.
- Server-side validation.
- Database persistence.
- Authorization.
- Loading states.
- Empty states.
- Error states.
- Success states.
- Accessibility.
- Responsive behavior.
- Monitoring.
- Automated testing.
- Documentation.

Do not leave incomplete flows, fake functionality, nonfunctional buttons, hardcoded production data, hidden placeholders, or silent failures.

Do not claim a feature is complete when required integrations or functionality are missing.

### Rule 06 — Security by design

Treat security as a mandatory architectural and implementation requirement.

Follow applicable OWASP guidance and secure development practices.

Enforce server-side authentication, authorization, tenant isolation, input validation, and least privilege.

Protect against injection, XSS, CSRF, SSRF, IDOR, broken access control, malicious file uploads, insecure deserialization, credential exposure, and abuse.

Never trust client-provided prices, permissions, ownership identifiers, or calculation results.

Never expose secrets, private business data, internal pricing, credentials, or sensitive customer information.

Use secure secret management, appropriate encryption, secure session handling, rate limiting, and audit logging.

Treat AI-generated content and uploaded documents as untrusted input.

Never execute arbitrary AI-generated code.

Do not introduce vulnerabilities through convenience shortcuts.

Perform dependency and secret scanning where supported.

### Rule 07 — Reliability and defensive programming

Handle expected failures explicitly.

Account for:

- Invalid and missing inputs.
- Unexpected data types.
- Empty datasets.
- Boundary values.
- Large payloads.
- Network interruptions.
- Timeouts.
- Duplicate requests.
- Concurrent operations.
- Partial failures.
- Third-party outages.
- Expired sessions.
- Stale data.
- Resource exhaustion.

Use appropriate timeouts, bounded retries, idempotency, transactions, cancellation, and cleanup.

Do not swallow exceptions or hide errors.

Provide useful user-facing error messages without exposing sensitive implementation details.

Avoid infinite loops, unbounded queues, uncontrolled recursion, and unnecessary resource consumption.

### Rule 08 — Performance, Memory, and Resource Management

Performance is a mandatory engineering requirement.

Optimize based on measurable evidence, representative workloads, and defined performance budgets.

Do not introduce premature optimization or unnecessary architectural complexity.

#### 8.1 Next.js optimization

Use appropriate combinations of:

- Route-level and component-level code splitting.
- Dynamic imports for heavy and noncritical modules.
- Lazy loading.
- React Server Components.
- Minimal client component boundaries.
- Static rendering where appropriate.
- Server-side rendering where required.
- Streaming and Suspense boundaries.
- Parallel data fetching.
- Selective route prefetching.
- Optimized images and fonts.
- Tree shaking.
- Bundle size analysis.
- Reduced hydration overhead.
- Appropriate caching and revalidation.

Do not expose authenticated, tenant-specific, confidential, or personalized information through shared public caches.

Do not use static rendering or aggressive caching where it would violate authorization, data freshness, or correctness.

#### 8.2 React optimization

Prevent unnecessary re-rendering and excessive client-side state.

Use selective state subscriptions, appropriate component boundaries, virtualization, debouncing, throttling, and request cancellation.

Use React.memo, useMemo, useCallback, useTransition, and useDeferredValue only where appropriate.

Do not apply memoization indiscriminately.

Use profiling to identify expensive rendering and calculation paths.

#### 8.3 API optimization

Implement appropriate pagination, field selection, request deduplication, batching, compression, caching, connection pooling, and efficient serialization.

Use cursor-based pagination for large or frequently changing datasets where appropriate.

Enforce maximum page sizes and payload limits.

Prevent unbounded data retrieval.

Use timeouts, bounded retries, idempotency, concurrency controls, backpressure, and graceful shutdown.

#### 8.4 Database optimization

Prevent N+1 queries and unnecessary database round trips.

Use appropriate indexes, query projections, composite indexes, transaction boundaries, connection pooling, and efficient query plans.

Inspect slow queries using appropriate PostgreSQL diagnostic tools.

Use aggregated analytics data instead of repeatedly scanning large raw event datasets.

Avoid unnecessary indexes, oversized transactions, and uncontrolled data growth.

Validate Prisma and Supabase connection pooling compatibility.

Do not assume that Supabase Auth automatically applies user-specific RLS policies to Prisma database connections.

Explicitly design and verify database roles, tenant-scoped queries, application authorization, and defense-in-depth controls.

#### 8.5 Memory and resource management

Prevent avoidable memory leaks, connection leaks, and resource leaks.

Clean up:

- Timers.
- Event listeners.
- Subscriptions.
- Observers.
- Streams.
- Pending requests.
- Temporary files.
- Database connections.
- Background jobs.
- Worker resources.
- Large in-memory objects.

Use bounded caches, queue limits, file size limits, execution budgets, cancellation, and resource lifecycle management.

Test repeated mounting and unmounting, repeated navigation, prolonged sessions, sustained traffic, and background job execution.

#### 8.6 Public widget runtime optimization

Maintain strict separation between the Studio application and the public widget runtime.

The public runtime must not include unnecessary Studio, administration, AI authoring, document processing, or editor dependencies.

Load only the components required by the active widget configuration where practical.

Use validated and versioned widget configurations.

Use appropriate CDN caching for public assets and immutable public configurations.

Implement correct cache invalidation and publication version consistency.

Use dependency-aware calculation evaluation to avoid recomputing unrelated expressions.

Execute nonconfidential calculations locally where safe.

Keep confidential pricing tables and business logic server-side.

Published widgets must not require AI inference for normal deterministic calculations.

Ensure iframe embedding does not introduce unnecessary host website performance degradation.

#### 8.7 Background processing

Use asynchronous background jobs for long-running AI generation, document extraction, notifications, and appropriate analytics aggregation.

Implement job concurrency limits, bounded retries, timeout policies, cancellation, idempotency, dead-letter handling, and monitoring.

Prevent queue exhaustion and duplicate processing.

#### 8.8 AI efficiency

Use template-first generation and deterministic processing wherever possible.

Select AI models according to task complexity, accuracy, latency, and cost.

Support provider abstraction and controlled fallback behavior.

Use structured outputs, token budgets, context optimization, request deduplication, and provider-supported prompt caching where appropriate.

Track AI usage and costs by workspace and operation.

Never introduce AI inference into normal published widget calculations.

### Rule 09 — Professional UI/UX and anti-generic design

Act as a senior product designer whenever implementing user-facing functionality.

Build intentional, coherent, commercially credible interfaces.

Use Mobbin for targeted design research when available.

Research individual screens, components, and user journeys rather than attempting to copy an entire application.

Study multiple relevant references and extract interaction patterns, information hierarchy, layout principles, and usability conventions.

Adapt those patterns to BuildKit's own design system and product requirements.

Record reference links and explain relevant design decisions.

If Mobbin is unavailable, disclose the limitation. Never fabricate design research.

Avoid generic AI-generated aesthetics, excessive gradients, gratuitous glassmorphism, unnecessary cards, oversized headings, inconsistent spacing, decorative clutter, and repetitive layouts.

Prioritize clear hierarchy, typography, accessibility, responsive behavior, meaningful feedback, and efficient task completion.

Reuse existing components and design tokens before introducing new ones.

Do not sacrifice usability for visual novelty.

### Rule 10 — Comprehensive testing

Every feature must have a documented testing strategy.

Use appropriate combinations of:

- Unit tests.
- Integration tests.
- API contract tests.
- End-to-end tests.
- Regression tests.
- Security tests.
- Accessibility tests.
- Performance tests.
- Property-based tests.
- Boundary-value tests.
- Failure-injection tests.

Cover happy paths, alternative paths, negative paths, edge cases, boundary conditions, realistic worst cases, and relevant concurrency scenarios.

Test authorization and cross-tenant access explicitly.

Test actual user journeys rather than only isolated functions.

Do not mock away critical behavior that the test is intended to verify.

Do not delete, weaken, skip, or modify valid tests simply to obtain a passing result.

Fix discovered regressions before declaring completion.

### Rule 11 — Deterministic business calculations

AI may assist with requirements, extraction, configuration, and rule generation.

AI must not be the authoritative runtime pricing or calculation engine.

Business calculations must use validated, deterministic, versioned rules.

Use appropriate decimal precision and explicit rounding policies.

Validate calculations independently on the server when required.

Prevent arbitrary expression execution, circular dependencies, invalid references, division by zero, numeric overflow, and excessive computational complexity.

Require explicit approval of business-critical pricing and calculation configurations before publication.

### Rule 12 — Documentation and architectural consistency

Maintain documentation alongside implementation.

Record significant architectural decisions using ADRs.

Keep API contracts, database documentation, security requirements, feature specifications, and testing documentation synchronized with actual behavior.

Do not introduce undocumented architectural deviations.

If a requested implementation conflicts with an approved architecture decision, identify the conflict before proceeding.

### Rule 13 — Git and change management

Keep changes focused and reviewable.

Inspect Git status and existing changes before editing.

Never discard unrelated user work.

Avoid destructive Git commands.

Never commit secrets or production credentials.

Do not push, force-push, deploy, or perform destructive database operations without explicit authorization.

Document migrations and rollback considerations.

### Rule 14 — Evidence-based completion

Never claim that a test passed unless it was actually executed successfully.

Never claim security, accessibility, performance, or production readiness without appropriate verification.

Distinguish verified results, assumptions, unresolved risks, and blocked checks.

Do not promise zero defects or absolute security.

Report incomplete work transparently.

### Rule 15 — Mandatory quality gate

Before declaring any feature complete:

1. Verify all acceptance criteria.
2. Review implementation scope.
3. Run formatting and lint checks.
4. Run type checking.
5. Run relevant unit and integration tests.
6. Run relevant end-to-end tests.
7. Run regression tests.
8. Review security and authorization.
9. Review accessibility and responsive behavior where applicable.
10. Check resource cleanup and performance implications.
11. Review database migrations and rollback considerations where applicable.
12. Review the final Git diff.
13. Update documentation.
14. Report actual results and remaining risks.

Do not proceed to the next feature while a mandatory quality gate remains unresolved.

If a check cannot run because of an environmental limitation, report the blocker and do not represent that check as passed.

### Rule 16 — Rate Limiting and Abuse Prevention

Implement distributed rate limiting appropriate to endpoint sensitivity, resource consumption, and abuse risk.

Support rate limits based on appropriate combinations of:

- IP address.
- Authenticated user.
- Workspace.
- Public widget.
- Session.
- Subscription plan.
- Operation type.

Do not use a single universal rate limit for every endpoint.

Apply stronger controls to authentication, AI generation, document uploads, lead submission, expensive calculations, and publishing.

Use Redis-backed rate limiting where distributed coordination is required.

Support HTTP 429 responses, Retry-After headers, appropriate quotas, concurrency limits, and abuse monitoring.

Account for legitimate shared networks, distributed attacks, trusted proxy configuration, and rate-limiter failure behavior.

Do not expose private operational details in rate-limit error messages.

Document proposed limits and validate them through load testing before production deployment.

### Rule 17 — Performance Budgets and Regression Prevention

Establish measurable initial performance budgets.

Proposed targets:

- Largest Contentful Paint: at most 2.5 seconds.
- Interaction to Next Paint: at most 200 milliseconds.
- Cumulative Layout Shift: at most 0.1.
- Typical local calculator evaluation: p95 at most 100 milliseconds.
- Standard synchronous API latency: p95 at most 500 milliseconds.
- Simple public widget initial compressed JavaScript: target at most 150 KB.
- Representative public widget Lighthouse performance score: target at least 90.
- Initial load-testing scenario: 1,000 concurrent public users.
- Monthly availability objective: 99.9%.
- Accessibility target: WCAG 2.2 AA.
- Zero AI inference calls for normal deterministic published calculations.

Treat these values as proposed engineering targets, not verified production results.

Define representative devices, network conditions, workloads, test environments, and measurement methods.

Measure Core Web Vitals using appropriate field percentiles when sufficient real-user data is available.

Establish bundle-size baselines and performance regression thresholds.

Use appropriate combinations of:

- Lighthouse CI.
- Next.js Bundle Analyzer.
- React profiling.
- Web Vitals.
- k6 load testing.
- Stress testing.
- Endurance testing.
- Database query analysis.
- Memory and heap profiling.
- API latency monitoring.
- OpenTelemetry tracing.

Prevent material performance regressions from being silently introduced by new features.

If a performance budget cannot be achieved, document the measured result, cause, trade-offs, remediation plan, and approval requirements.

Never claim that a performance target has been achieved without executing the relevant verification.
