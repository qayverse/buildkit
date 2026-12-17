# ADR-003: Immutable approval and publication

Status: proposed. Date: 2026-12-18. Approver: project owner, approval not yet recorded.

## Context
BuildKit needs guided authoring, deterministic approved business logic and secure multi-tenant delivery without premature operational complexity. Phase01 authorizes design only.

## Decision recommended
Freeze full config and exact rate snapshots; approval binds checksum; publication atomically swaps generation.

## Alternatives and tradeoffs
Mutable live configuration breaks approvals and replay; cache-only publication risks stale pointer inconsistency.

## Consequences and migration path
Retain referenced versions; rollback creates new event and rechecks safety.

## Verification
Concurrent publication and stale quote tests.

## Approval and references
This proposal is not an accepted technology or deployment authorization. See [system design](../system-design.md), [technology evaluation](../technology-stack.md) and [architecture review](../architecture-review.md). Record explicit owner decision/date before marking accepted.
