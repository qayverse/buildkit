# Development workflow

1. Read root instructions, relevant policies, accepted ADRs and feature requirements. Inspect Git status and preserve user changes.
2. Inspect implementation and reusable assets; record affected consumers and baseline check results. In Phase 00 there is no application baseline.
3. Prepare a focused plan with acceptance criteria, risks, security/data impact and rollback. Surface architecture conflicts before implementation.
4. Implement only authorized scope across applicable layers; maintain tests and documentation alongside changes.
5. Execute the [quality gate](definition-of-done.md), inspect the final diff and untracked files, and resolve failures.
6. Report changes, evidence and limitations. Do not advance to another feature with unresolved mandatory checks.

Use the [feature template](../features/feature-template.md) for new features and the pull request template for review. Proposed architectures require explicit acceptance before dependent implementation. Push, remote publication, deployment and destructive database changes require explicit authorization.
