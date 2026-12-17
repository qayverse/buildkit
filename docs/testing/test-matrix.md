# Requirements-to-tests matrix

Status: proposed architecture; owner approval pending. Targets are not measured results.

Every feature acceptance criterion gets REQ-ID and links cases below plus API/DB contract tests. Evidence records command, revision, environment, fixture version, seed and actual output. These are planned tests, not executed application tests.

| ID / requirement | Level and setup | Expected outcome |
| --- | --- | --- |
| NUM-01 decimal accuracy | Unit; independent golden values | 0.1+0.2=0.3; 3×12.50=37.50 |
| NUM-02 rounding | Unit/property; +/-1.005 and currency scales | HALF_UP/HALF_EVEN distinctions, explicit stage |
| NUM-03 schedules | Unit/property; zero/nonzero rates, 1/600 periods | final principal zero; sum principal exact; approved fixtures |
| AST-01 invalid formulas | Unit/fuzz; refs, operators, types, cycles | stable typed errors, no execution |
| AST-02 conditional rules | Unit; invalid unchosen branch arithmetic | lazy branch; both branches statically typed |
| TAB-01 complex rates | Unit/property; duplicate/missing keys, tier edges | reject ambiguity, exact boundary tariffs |
| EDIT-01 concurrency | Integration real DB; two equal revisions | one success, one409; no lost update |
| PUB-01 concurrent publish | Integration; same expected generation | one pointer swap, one409; coherent artifact |
| VER-01 stale version | API/E2E; update while visitor editing |409 reconfirmation, no silent new price |
| SUB-01 duplicates | Integration; concurrent same key/body | one quote/lead/usage event, same receipt |
| TEN-01 isolation | API/DB; two tenants and all roles | foreign read/list/write denial and no metadata leak |
| PRE-01 preview | API/E2E; expire/revoke token | denied next request, no live lead/billing effects |
| DOC-01 hostile files | Isolated integration; macros, bombs, malformed PDF | quarantine/reject within resource caps |
| AI-01 failures | Contract; refusal, timeout, malformed proposal | unchanged draft, budget released/settled once |
| OUT-01 outages | Failure injection storage/AI/email/payment | bounded retries, outbox replay, runtime independent of AI |
| UI-01 browser/mobile | Playwright Chromium/Firefox/WebKit at360/768/1280 | shared renderer semantics, complete journey |
| A11Y-01 accessibility | Automated + keyboard/screen-reader manual | labels, focus, contrast, status announcements, 200% zoom |
| PERF-01 resource limits | Load worst permitted AST and many tenants | budget rejection, pool/queue bounds, cancellation cleanup |
| REC-01 partial failure | Crash after artifact write/before pointer; after outbox delivery | safe orphan cleanup, no duplicate effects |
| SEC-01 public projection | Bundle/JSON/log sentinel inspection | no private tables, credentials or internal pricing |
| WEB-01 webhook | Contract signed raw fixtures and reorder | replay safe, no forged entitlement |
| DR-01 restore | Isolated restored backup plus tombstones | RPO/RTO measured, integrity and tenant checks pass |
| AUTH-01 Supabase | Supertest with wrong issuer, expired token and removed membership | NestJS rejects access before tenant reads, including after membership changes |
| JOB-01 duplicate delivery | Replay outbox dispatch, cancel during a retry, then finish the stale attempt | No duplicate usage, stale writes or duplicate terminal notifications |
| EDIT-02 autosave | Save three edits, checkpoint and restore | Revision advances on each write, only deliberate checkpoints add history, stale restore conflicts |
| PUB-02 price change | Publish between evaluation and quote commit | Recheck under lock returns 409 without a lead, quote or usage write |
| SIM-01 customer mode | Simulate contact and quote in draft and shared preview | No live lead, analytics event, email, billing usage or persistent test receipt |
| I18N-01 language | Render the same fixture in en, ur, es, nl and ar | Correct direction and translated labels, identical canonical result |
| FR-17 client review | Try a preview token, revoked invite and different version | None authorizes sign-off or publication |
| MIG-01 version evolution | Contract old configs and new renderer | supported versions replay; unsupported fail closed |

## Environments and gates
Unit fixtures are synthetic and checked in later. Integration uses disposable real PostgreSQL with actual app RLS role and storage emulator; do not mock tenant isolation or transaction races. Provider contract tests use sandbox accounts and captured sanitized signed fixtures. Staging has separate secrets/buckets/DB and no production PII. Hold-out AI evaluation data cannot enter prompt tuning fixtures.

CI: formatting/lint/types, unit/property, integration and contract checks, dependency/secret/license scans, public bundle checks, critical E2E and accessibility smoke. Nightly/full release: extended seeded property tests, browser matrix, load/failure/recovery rehearsals. Proposed thresholds: all critical cases pass, no unexplained changed numerical golden values, no unresolved critical/high exploitable security findings, no critical journey accessibility blocker, measured performance within targets. Coverage percentages supplement risk coverage; target90% branch coverage engine, not a replacement for independent fixtures. Never weaken tests to pass.
