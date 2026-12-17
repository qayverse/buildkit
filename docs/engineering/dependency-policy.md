# Dependency policy

ADR-008 establishes the approved stack, including pnpm, Turborepo, Gitleaks and Trivy. Replacing an approved technology requires product-owner approval. Exact versions and compatibility checks remain pending. Do not install packages during this documentation amendment.

Future proposals must identify the need, existing alternatives, maintenance activity, license compatibility, provenance, transitive footprint, security history and exit strategy. Prefer supported minimal dependencies; do not add a package for trivial behavior already available.

After toolchain approval, commit appropriate lockfiles, pin reproducible versions, review updates, scan dependencies and secrets where supported, and verify regressions before merging. Track exceptions with owner, justification, expiry and compensating controls. Never suppress a vulnerability without documented assessment. Dependency installation does not authorize sending project data to third parties.
