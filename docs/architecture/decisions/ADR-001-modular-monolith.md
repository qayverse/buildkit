# ADR-001: Modular monolith with workers

Status: proposed. Date: 2026-12-18. Approver: project owner, approval not yet recorded.

## Context
BuildKit needs guided authoring, deterministic approved business logic and secure multi-tenant delivery without premature operational complexity. Phase01 authorizes design only.

## Decision recommended
Use a Next.js Studio frontend, NestJS REST transport over modular domain services, independently executable BullMQ workers and a separate public renderer. The core choice is approved by ADR-008; detailed boundaries in this proposal remain subject to review.

## Alternatives and tradeoffs
A synchronous monolith blocks on parsing; separate frontend/backend and microservices add deployment/consistency costs.

## Consequences and migration path
Split runtime API deployment when public traffic competes with Studio; preserve domain contracts.

## Verification
Load-test isolation and worker crash recovery before launch.

## Approval and references
This proposal is not an accepted technology or deployment authorization. See [system design](../system-design.md), [technology evaluation](../technology-stack.md) and [architecture review](../architecture-review.md). Record explicit owner decision/date before marking accepted.
