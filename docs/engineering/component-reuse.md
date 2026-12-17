# Reuse policy

Before adding a capability, search existing components, tokens, hooks, validators, contracts, services and tests. Record candidates in the implementation plan, including why a candidate fits or does not.

Prefer extending a tested implementation compatibly. Identify consumers before changing shared behavior and run their regression tests. Keep business rules and shared contracts authoritative in one place.

Extract shared behavior only when actual use cases justify it; distinguish coincidental similarity from a shared responsibility. Avoid wrappers that merely rename an API, speculative inheritance and duplicated logic for speed. If duplication is temporarily unavoidable, document owner, reason and removal criteria in the feature specification.
