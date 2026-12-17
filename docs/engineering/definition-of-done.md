# Definition of done

The owner amendment adds mandatory applicable checks: bundle growth against baseline/budget; component reuse; unnecessary API requests; bounded queries and correct pagination; resource leaks in relevant lifecycle/endurance tests; operation-sensitive distributed rate limits; cache isolation/invalidation; material performance regressions; authorization/tenant isolation; representative failure/load behavior; and compliance with [performance budgets](../testing/performance-budgets.md). Record measured results and explicit blocked/unexecuted/not-applicable status. Exceptions require evidence, remediation and owner approval; security/correctness/accessibility cannot be traded away.

For every feature, record each gate as passed, failed, blocked or not applicable, with evidence and a reason for non-applicability. A missing tool is blocked when the check applies; it is never a pass.

1. Verify every acceptance criterion against observable behavior.
2. Review scope and existing contracts for unintended changes. Check whether a simpler approach meets the same requirements. Remove unnecessary complexity introduced by this change while preserving security, tenant isolation, correctness, accessibility and required tests.
3. Execute formatting and lint checks.
4. Execute type checks.
5. Execute relevant unit and integration tests.
6. Execute relevant end-to-end journeys.
7. Execute regression checks for changed shared consumers.
8. Review security, server authorization and tenant boundaries.
9. Review accessibility and responsive behavior where applicable.
10. Review resource cleanup, failure handling and performance.
11. Review migrations and rollback where applicable.
12. Inspect final Git diff and all newly created files.
13. Synchronize documentation, contracts and ADRs.
14. Report actual commands/results, unresolved risks and blockers.

Fix failures before declaring completion. Do not proceed to the next feature while a mandatory gate is unresolved. For this documentation-only phase, application lint/types/tests, UI, runtime performance and migration gates are not applicable because no implementation exists. Documentation integrity and scope review remain required.
