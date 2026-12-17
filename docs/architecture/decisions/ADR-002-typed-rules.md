# ADR-002: Typed deterministic engine

Status: proposed. Date: 2026-12-18. Approver: project owner, approval not yet recorded.

## Context
BuildKit needs guided authoring, deterministic approved business logic and secure multi-tenant delivery without premature operational complexity. Phase01 authorizes design only.

## Decision recommended
Use strict AST, decimal strings, pinned engine versions and bounded evaluation; no arbitrary code.

## Alternatives and tradeoffs
JavaScript expressions are unsafe; industry-specific engines duplicate behavior; AI runtime cannot guarantee approved prices.

## Consequences and migration path
Operator additions require registry/version compatibility and golden fixtures.

## Verification
Independent numerical, fuzz and privacy-projection tests.

## Approval and references
This proposal is not an accepted technology or deployment authorization. See [system design](../system-design.md), [technology evaluation](../technology-stack.md) and [architecture review](../architecture-review.md). Record explicit owner decision/date before marking accepted.
