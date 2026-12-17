# Coding standards

Use strict TypeScript, ESLint and Prettier under ADR-008. Version pins and detailed configuration remain pending.

Use explicit typed contracts at module boundaries and validate untrusted values at runtime. Keep domain rules separate from presentation and infrastructure. Prefer descriptive names, focused functions and explicit side effects. Explain non-obvious tradeoffs in comments.

Use constants or domain types for meaningful values. Remove dead paths and debug artifacts. Never conceal problems with unsafe assertions, ignored lint errors or disabled type checking. Handle failures with useful, non-sensitive messages and observable internal diagnostics.

Review boundary inputs, duplicate/concurrent operations and partial failure. Bound retries and work; clean up resources on success, cancellation and error. Measure performance before optimizing. Document applicable numeric precision and rounding semantics.

When implementation is authorized, pin the approved tools and enforce the same reproducible checks locally and in CI.
