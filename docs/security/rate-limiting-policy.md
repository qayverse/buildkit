# Distributed rate limiting

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

Use Redis-backed coordination for distributed limits, with atomic operations and bounded cardinality/TTL. Combine IP, authenticated user, workspace, public widget, session, subscription plan and operation according to risk. Existing [API profiles](../api/api-specification.md) remain proposed initial limits: auth5/min/account+IP; AI2 concurrent/50jobs/day/workspace plus cost cap; uploads10/hour/workspace and200MiB/day; evaluation60/min/session and300/min/widget; leads5/min/session and100/hour/IP; publishing additionally5/min/workspace with reauthentication. Validate under load before production.

Return429 and Retry-After with safe generic errors; monitor abuse and quota saturation without leaking internal topology. Trust forwarded IP headers only from configured proxies; test spoofed headers and IPv6 normalization. Account for shared NAT via user/workspace dimensions and progressive challenge instead of blunt universal bans. Distributed attacks require widget/workspace/global budgets too.

Redis unavailable: fail closed503 for expensive AI/uploads/publishing and sensitive submissions; public immutable asset delivery continues; cheap public reads may use conservative bounded local emergency limits with alerts. Do not silently allow unlimited evaluation. Queue Redis requires persistence/no-eviction and operational headroom; rate-limit keys should use a separate logical namespace and preferably separate capacity instance if eviction/load threatens jobs. Failures cannot grant entitlements or skip authorization.
