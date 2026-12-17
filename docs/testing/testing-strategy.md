# Testing strategy

Map each feature to acceptance criteria and risks. ADR-008 approves Vitest, Playwright, fast-check, Supertest, axe-core and k6 with GitHub Actions. Exact versions and execution remain pending. The [test matrix](test-matrix.md) defines requirement IDs, scenarios, environments, fixtures, CI gates and release criteria.

Use unit tests for deterministic rules, integration tests for real boundaries, API contract tests for compatibility and end-to-end tests for critical user journeys. Add regression, security, accessibility, performance, property-based, boundary and failure-injection tests when relevant.

Cover happy and alternative paths, invalid/missing data, empty datasets, limits, large payloads, timeouts, stale data, duplicates, concurrent writes, partial failure and third-party outages. Explicitly exercise authentication, authorization and cross-tenant denial using separate tenants and roles.

Do not mock the boundary whose behavior the test claims to verify. Use synthetic fixtures and reproducible inputs. Record commands, environment, revision, results and blockers. Never weaken valid tests to pass. See [case standard](test-case-standard.md) and [regression policy](regression-policy.md).
