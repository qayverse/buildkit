# ADR-004: Workspace tenancy and relational isolation

Status: proposed. Date: 2026-12-18. Approver: project owner, approval not yet recorded.

## Context
BuildKit needs guided authoring, deterministic approved business logic and secure multi-tenant delivery without premature operational complexity. Phase01 authorizes design only.

## Decision recommended
Use composite tenant FKs, explicit policy checks and PostgreSQL FORCE RLS with restricted application role.

## Alternatives and tradeoffs
Database per tenant raises initial operating cost; application filters alone offer less defense in depth.

## Consequences and migration path
Large regulated tenants may later justify dedicated databases through repository boundary.

## Verification
Two-tenant pooled-connection tests under real non-owner roles.

## Approval and references
This proposal is not an accepted technology or deployment authorization. See [system design](../system-design.md), [technology evaluation](../technology-stack.md) and [architecture review](../architecture-review.md). Record explicit owner decision/date before marking accepted.
