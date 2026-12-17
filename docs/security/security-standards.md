# Security standards

The approved stack additionally requires [Supabase security](supabase-security.md) and [distributed rate limits](rate-limiting-policy.md): backend token verification, explicit tenant authorization, restricted Prisma connections, private Storage and short-lived signed access, no service-role key exposure, tenant cache isolation, safe public/private projections, HTTP headers/CSP, legitimate iframe embedding and postMessage validation, supply-chain checks and sensitive-data redaction.

Established requirements; concrete controls, providers and tooling await architecture approval. Apply relevant OWASP guidance during design and review, recording the version and applicability at that time.

Enforce authentication, authorization, tenant scoping and least privilege on the server at every protected boundary. Never trust client prices, calculation outputs, permissions or ownership identifiers. Test object-level access and cross-tenant denial.

Validate types, sizes and allowed values; use safe query and output APIs. Address injection, XSS, CSRF, SSRF, IDOR, broken access control and unsafe deserialization. Uploaded files need bounded size, type/content validation, isolated processing and malicious-content controls. Do not fetch arbitrary destinations or execute arbitrary AI-generated code.

Keep secrets outside source control, use approved secret management, appropriate encryption and secure session lifecycle controls. Rate-limit abuse and record security-relevant audit events without sensitive payloads. Define timeouts, resource bounds and safe error responses.

Before implementation, document trust boundaries, threat mitigations and verification. Before release, review dependencies and secrets where supported and resolve findings through tracked ownership. No scanner or runtime security control is active in Phase 00.
