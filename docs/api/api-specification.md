# Versioned API specification

Proposed NestJS REST contracts under /api/v1. Supabase Auth handles signup, email verification, sign-in, refresh, password recovery and sign-out. Studio uses the provider flow and a host-only secure session cookie. Studio server requests forward the access token to NestJS for independent verification. No password storage or duplicate session service. Protect cookie mutations with CSRF and origin checks. Apply profile A through provider controls and any Studio auth entry points. Public and preview routes never receive Studio cookies.

## Shared contracts and validation
JSON uses camelCase; database mapping uses snake_case. UUID IDs, decimal strings, UTC ISO instants, bounded plain text, strict unknown-field rejection. Schemas are defined in [Universal Widget Schema](../architecture/universal-widget-schema.md), [database design](../database/database-design.md) and this section. Output DTOs omit secret refs, credentials, token hashes and internal errors. Private record responses remain authenticated; public responses use dedicated allowlists.

Workspace={id,name,slug,status}; Membership={id,userId,role,status}; Widget={id,name,slug,archivedAt,activeGeneration}; BusinessProfile uses its database fields excluding workspace metadata; DiscoverySession={id,revision,questionnaireVersion,answers,status}; ConfigPatch={op:add/replace/remove,path:allowlisted JSON pointer,value?:typed JSON}; ValidationReport={revision,valid,issues:[{code,path,message,severity}]}; EvaluationResult={versionId,engineVersion,outputs,errors,inputHash,snapshotHashes}; QuoteReceipt={id,versionId,amount,currency,expiresAt}; JobReceipt={jobId,statusUrl}; JobStatus={id,kind,status,progress:0..100,errorCode?,resultRef?}; Page<T>={items:T[],nextCursor:string?}. Named version/rate/template types follow the linked specs. Contact={email?,phone?,name?}, at least one channel; Consent={textVersion,accepted:true,purpose}. Never return full lead data to public submitters.

All authenticated workspace endpoints require current membership + role check + TenantContext/RLS. editor+ means editor/admin/owner. Object IDs must belong to both workspace and parent path resource. Unauthorized foreign objects return 404. Public slug lookup supplies tenant context server-side. Preview tokens authorize only their snapshot. Admin access uses separate MFA role and explicit support scope.

## Common errors, limits and concurrency
Error envelope {error:{code,message,requestId,details?:[{path,code}]}}; no stack/private rule values. Common applicable statuses on every endpoint: 400 malformed, 401 missing/invalid auth, 403 insufficient role/CSRF, 404 missing/foreign resource, 409 revision/idempotency/state conflict, 413 oversized, 422 schema/domain validation, 429 quota (Retry-After), 503 transient unavailable. GET may return 304 only for safe immutable public assets; private JSON is no-store.

Rate profiles (initial targets, tune under load): R=120 reads/min/user + workspace budget; W=30 writes/min/user and 120/workspace; A=5 auth attempts/min/IP and account with progressive delay; C=60 eval/min/session and 300/min/slug plus IP cap; L=5 submissions/min/session and 100/hour/IP with risk-based challenge; U=10 uploads/hour/workspace, 200MiB/day; AI=2 concurrent/50 jobs/day/workspace plus token/cost cap; P=120/min/IP and 1000/min/slug, events max20/batch; H=provider ingress 1000/min with durable backpressure and alerts. Distributed enforcement is edge + Redis-backed coordination with PostgreSQL authoritative usage quotas; never rely on a single process counter.

Require Idempotency-Key UUID for workspace creation, checkpoint and restore requests, durable job requests, billing actions, publication mutations and live lead/quote submissions. Scope receipts by workspace, operation and verified actor or server-issued public session. Bind the request hash to the target and version. Reauthorize before replay. Retain receipts at least 24h and return 409 for a changed body. Initial workspace creation uses the creator and requested unique slug to locate the receipt in the new workspace. Analytics and webhooks deduplicate event IDs. Pure tests and evaluations need no stored receipts. Never persist bearer tokens or signed URLs in a receipt. Reissue temporary access only after a fresh permission check. DELETE is idempotent. PATCH requires If-Match revision; missing header ->428, mismatch ->409 with current revision. Publication uses expectedGeneration in addition to operation idempotency. Collections use opaque keyset cursor (createdAt,id), limit default25/max100; reject tampered/cross-tenant cursors. Endpoint table overrides refine these defaults, not bypass them.

| Method | Path | Auth / authorization | Request schema | Success response | Limit | Audit action | Endpoint validation / semantics |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GET | /auth/session | session | none | 200 {user,memberships,expiresAt} | R | none | no-store |
| GET | /workspaces | session | cursor,limit | 200 Page<Workspace> | R | none | only memberships |
| POST | /workspaces | session | {name,slug} | 201 Workspace | W | workspace.create | transaction creates owner |
| GET | /workspaces/{w} | member | none | 200 Workspace | R | none | active membership |
| PATCH | /workspaces/{w} | owner/admin | {name} | 200 Workspace | W | workspace.update | If-Match |
| POST | /workspaces/{w}/memberships | owner/admin | {userId,role} | 201 Membership | W | member.add | existing verified user; owner only grants owner |
| PATCH | /workspaces/{w}/memberships/{id} | owner/admin | {role,status} | 200 Membership | W | member.change | last owner and self-escalation checks |
| GET | /workspaces/{w}/profile | member | none | 200 BusinessProfile | R | none | workspace scope |
| PATCH | /workspaces/{w}/profile | owner/admin/editor | {legalName,industryId?,countryCode?,timezone,profile} | 200 BusinessProfile | W | profile.update | If-Match; typed facts |
| GET | /templates | session | capability?,industry?,cursor,limit | 200 Page<Template> | R | none | published global versions only |
| GET | /templates/{id}/versions/{version} | session | none | 200 TemplateVersion | R | none | immutable published record |
| POST | /workspaces/{w}/discovery | editor+ | {templateVersionId?,objective} | 201 DiscoverySession | W | discovery.create | bounded objective |
| PATCH | /workspaces/{w}/discovery/{id} | editor+ | {answers} | 200 {session,recommendations,missingFacts} | W | discovery.update | If-Match; graph validation |
| GET | /workspaces/{w}/discovery/{id} | editor+ | none | 200 DiscoverySession | R | none | workspace resume |
| GET | /workspaces/{w}/widgets | member | cursor,limit,status? | 200 Page<Widget> | R | none | analyst sees permitted metadata |
| POST | /workspaces/{w}/widgets | editor+ | {name,templateVersionId?,discoverySessionId?} | 201 {widget,draft} | W | widget.create | all references same workspace except catalogue |
| GET | /workspaces/{w}/widgets/{id} | member | none | 200 Widget | R | none | no private config for analyst |
| PATCH | /workspaces/{w}/widgets/{id} | editor+ | {name,archived?} | 200 Widget | W | widget.update | archive blocks active publication until unpublish |
| GET | /workspaces/{w}/widgets/{id}/draft | editor+ | none | 200 AuthoringEnvelope | R | none | no-store |
| PATCH | /workspaces/{w}/widgets/{id}/draft | editor+ | {operations:ConfigPatch[]} | 200 {revision,config,issues} | W | draft.update | If-Match required; paths allowlist |
| POST | /workspaces/{w}/widgets/{id}/checkpoints | editor+ | {revision} | 201 {revision,createdAt} | W | draft.checkpoint | require current revision, deduplicate by widget and revision |
| POST | /workspaces/{w}/widgets/{id}/restore | editor+ | {checkpointRevision,expectedRevision} | 200 AuthoringEnvelope | W | draft.restore | same widget, checkpoint current state and advance revision atomically |
| POST | /workspaces/{w}/widgets/{id}/validate | editor+ | {revision} | 200 ValidationReport | C | draft.validate | exact revision |
| POST | /workspaces/{w}/widgets/{id}/test | editor+ | {revision,inputs,snapshotIds:[]} | 200 EvaluationResult | C | calculation.test | test mode; no durable leads |
| POST | /workspaces/{w}/widgets/{id}/versions | editor+ | {revision} | 201 WidgetVersion | W | version.freeze | valid schema and fixtures; immutable snapshot |
| GET | /workspaces/{w}/widgets/{id}/versions | editor+ | cursor,limit | 200 Page<WidgetVersionSummary> | R | none | tenant/widget scope |
| GET | /workspaces/{w}/widgets/{id}/versions/{v} | editor+ | none | 200 ApprovedVersion | R | none | immutable complete private version |
| POST | /workspaces/{w}/widgets/{id}/approvals | owner/admin | {versionId,configChecksum,confirmed:true} | 201 Approval | W | version.approve | recent reauth; checksum equality |
| POST | /workspaces/{w}/widgets/{id}/publish | owner/admin | {versionId,approvalId,expectedGeneration} | 200 Publication | W | publication.publish | atomic generation CAS, also enforce publishing limit in the rate policy |
| POST | /workspaces/{w}/widgets/{id}/unpublish | owner/admin | {expectedGeneration} | 200 Publication | W | publication.unpublish | active=false, generation increment |
| POST | /workspaces/{w}/widgets/{id}/rollback | owner/admin | {versionId,approvalId,expectedGeneration} | 200 Publication | W | publication.rollback | older approved supported version |
| POST | /workspaces/{w}/widgets/{id}/preview-links | editor+ | {revision,expiresInSeconds} | 201 {id,url,expiresAt} | W | preview.create | 60–604800 seconds; token returned once |
| DELETE | /workspaces/{w}/preview-links/{id} | editor+ | none | 204 | W | preview.revoke | idempotent revocation |
| POST | /preview/exchange | preview token | {token} | 200 {scopedToken,expiresAt,projection} | P | preview.access | hash/expiry/revocation; no-store |
| POST | /preview/evaluate | preview scoped bearer | {inputs} | 200 EvaluationResult | C | none | frozen snapshot and test mode only |
| GET | /public/widgets/{slug} | public | none | 200 {generation,projection} | P | none | active pointer, public allowlist only |
| POST | /public/widgets/{slug}/evaluate | public | {generation,versionId,inputs} | 200 EvaluationResult | C | none | active generation; no private trace |
| POST | /public/widgets/{slug}/quotations | public | {generation,versionId,inputs,contact?,consent?} | 201 QuoteReceipt | L | quote.create | server recalculation; no supplied totals |
| POST | /public/widgets/{slug}/leads | public | {generation,versionId,contact,consent,inputs?} | 201 {receiptId} | L | lead.create | approved lead schema; no contact echo |
| POST | /public/widgets/{slug}/events | public | {events:[{id,kind,occurredAt}]} | 202 {accepted} | P | none | max20; allowed kinds; no PII |
| GET | /workspaces/{w}/leads | owner/admin/authorized analyst | cursor,limit | 200 Page<Lead> | R | lead.read | field-level PII access |
| GET | /workspaces/{w}/analytics | member | widgetId?,from,to,grain | 200 Aggregate[] | R | none | max90-day range; aggregates only |
| POST | /workspaces/{w}/documents | editor+ | {filename,mediaType,sizeBytes,sha256} | 201 {documentId,uploadUrl,expiresAt} | U | document.create | 20MiB max; signed target |
| POST | /workspaces/{w}/documents/{id}/finalize | editor+ | {sha256} | 202 JobReceipt | U | document.finalize | verify object and enqueue once |
| GET | /workspaces/{w}/documents/{id} | editor+ | none | 200 {document,candidates,issues} | R | document.read | no raw unsafe content rendering |
| DELETE | /workspaces/{w}/documents/{id} | owner/admin | none | 202 JobReceipt | W | document.delete | referenced sources policy; legal hold |
| GET | /workspaces/{w}/rate-cards | editor+ | cursor,limit | 200 Page<RateCard> | R | none | workspace scope |
| POST | /workspaces/{w}/rate-cards | editor+ | {name} | 201 RateCard | W | rate.create | unique workspace/name |
| POST | /workspaces/{w}/rate-cards/{id}/versions | editor+ | {rows,provenance,baseVersionId?} | 201 RateCardVersion | W | rate.version | typed rows, unique keys |
| POST | /workspaces/{w}/rate-cards/{id}/versions/{v}/approve | owner/admin | {checksum,confirmed:true} | 200 RateCardVersion | W | rate.approve | immutable after approval |
| POST | /workspaces/{w}/ai-jobs | editor+ | {task,widgetId?,baseRevision?,documentId?,instructions} | 202 JobReceipt | AI | ai.create | quota reservation and authorized context |
| GET | /workspaces/{w}/jobs/{id} | creator or owner/admin | none | 200 JobStatus | R | none | no provider secrets; tenant check |
| POST | /workspaces/{w}/jobs/{id}/cancel | creator or owner/admin | {} | 202 JobStatus | W | job.cancel | cooperative stop; fenced late writes |
| GET | /workspaces/{w}/integrations | owner/admin | none | 200 IntegrationSummary[] | R | integration.read | never return secrets |
| PUT | /workspaces/{w}/integrations/{kind} | owner/admin | {settings,secret?} | 200 IntegrationSummary | W | integration.update | destination allowlist and vault storage |
| GET | /workspaces/{w}/billing | owner | none | 200 {subscription,usage,limits} | R | billing.read | verified entitlement only |
| POST | /workspaces/{w}/billing/checkout | owner | {planId,returnPath} | 200 {checkoutUrl} | W | billing.checkout | server plan lookup, same-origin return path |
| POST | /workspaces/{w}/billing/portal | owner | {returnPath} | 200 {portalUrl} | W | billing.portal | server customer lookup |
| POST | /webhooks/billing/{provider} | provider signature | raw provider payload | 200 {received:true} | H | billing.webhook | verified signature, replay window, durable receipt |
| GET | /admin/workspaces | platform admin+MFA | cursor,limit | 200 Page<WorkspaceSummary> | R | admin.read | no implicit tenant private data |
| POST | /admin/workspaces/{w}/suspend | platform admin+MFA | {reason} | 200 WorkspaceSummary | W | admin.suspend | support grant/reason and audit |
| POST | /admin/templates/{id}/versions | platform admin+MFA | {templateVersion} | 201 TemplateVersion | W | template.version | catalogue validation and independent fixtures |

## Webhooks and asynchronous delivery
Verify raw bytes with provider signature and timestamp tolerance (proposed 5 minutes), rotate signing secrets with overlap, reject unknown provider and invalid signatures before parsing actions. Persist unique provider/event receipt, return 2xx after durable acceptance, process idempotently. Out-of-order billing events fetch current provider state; browser checkout success never grants paid entitlement. [Stripe documents webhook verification and delivery behavior](https://docs.stripe.com/webhooks). Outbound integration requests use allowlisted HTTPS destinations, DNS/IP checks against private ranges, bounded redirects and timeouts; credentials come from a secret manager.

Jobs return 202 and status URL. Poll with 1s->2s->5s->10s bounded backoff, cancel on navigation. SSE is a future optional transport, not required MVP infrastructure. Queues deliver at least once; consumers deduplicate and conditionally commit by attempt generation. Errors remain stable codes; provider payloads never leak through status responses.

## OpenAPI and evolution
In implementation, generate OpenAPI 3.1 from shared request/response schemas, lint it and diff breaking changes in CI. Test Supabase session verification separately from NestJS domain contracts. Breaking request/response semantics require /v2 and a deprecation window; schema and engine versions are separate from API version. Do not claim this Markdown is a generated/validated OpenAPI artifact. Contract tests must cover each route's positive, role-denial, foreign-tenant, invalid-body, quota and duplicate/stale cases before release.
