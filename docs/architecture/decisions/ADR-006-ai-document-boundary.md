# ADR-006: Untrusted AI and document authoring

Status: proposed. Date: 2026-12-18. Approver: project owner, approval not yet recorded.

## Context
BuildKit needs guided authoring, deterministic approved business logic and secure multi-tenant delivery without premature operational complexity. Phase01 authorizes design only.

## Decision recommended
AI proposes drafts only; documents are scanned/parsed in isolation; all rates require human approval.

## Alternatives and tradeoffs
Autonomous code generation/publication grants excessive authority; parsing in web requests risks resource exhaustion.

## Consequences and migration path
Add OCR/provider adapters only after privacy and workload evaluation.

## Verification
Adversarial extraction and no-authority tests.

## Approval and references
This proposal is not an accepted technology or deployment authorization. See [system design](../system-design.md), [technology evaluation](../technology-stack.md) and [architecture review](../architecture-review.md). Record explicit owner decision/date before marking accepted.
