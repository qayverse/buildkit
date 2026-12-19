# Master feature registry

Studio integration update — the owner explicitly authorized dashboard and create/onboarding integration. The dashboard reads workspace APIs, and onboarding saves resumable progress and widget drafts through the existing backend. Browser-only samples remain at `/preview`. This is partial delivery of the registry, not completion of every requirement. Hosted verification remains open; see [integration evidence](../testing/studio-api-integration.md) and [account verification](../../UI-CHECKLIST.md#ui-02--authentication-and-recovery). Original scope statements below describe the documentation phase.

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

No earlier numbered master registry existed in the repository. Preserve existing capabilities and priority order from [template catalogue](template-catalogue.md) and [product vision](product-vision.md); do not invent FR-01–FR-13 mappings. The IDs below are owner-specified. No requirement is implemented.

| ID    | Feature                               | Shared owner / acceptance requirement                                                                                       | Priority       |
| ----- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------- |
| FR-14 | Smart Template Recommendation         | Discovery engine filters/scores existing template versions; explain recommendations; no AI required per interaction         | P0 — MVP       |
| FR-15 | Save and Resume Setup                 | Discovery sessions persist answers/version/revision; authenticated resume and conflict handling                             | P0 — MVP       |
| FR-16 | Live Sample Customer Mode             | Shared renderer plus test evaluation; visibly marked; zero production leads, analytics, billing or notifications            | P0 — MVP       |
| FR-18 | Industry-Specific Adaptive Onboarding | Versioned conditional question graph, reuse confirmed profile data, skip irrelevant questions                               | P0 — MVP       |
| FR-22 | Central Business Profile              | Reusable facts with source/version; explicit widget override precedence; no live repricing from profile edits               | P0 — MVP       |
| FR-17 | Shareable Client Approval             | Expiring/revocable access, exact immutable version/checksum and identity evidence; acceptance never silently publishes      | P1 — Expansion |
| FR-19 | Smart Add-on Recommendations          | Approved compatibility/eligibility rules in shared template/decision engine; explain and allow decline                      | P1 — Expansion |
| FR-20 | Rate-Card Change Detection            | Diff immutable old/new rate versions; create reviewed draft; never silently change approved published prices                | P1 — Expansion |
| FR-21 | Multilingual Widget Rendering         | Shared locale contract, English/Urdu/Spanish/Dutch/Arabic and extensible locales; RTL/LTR and locale-independent arithmetic | P1 — Expansion |

## Localization and profile invariants

P0 includes locale-ready contracts, RTL/LTR layout and locale-independent arithmetic. FR-21 delivers multilingual widget rendering in P1. Store stable message/option IDs and canonical decimal/date values independently of translated labels. Locale registry defines BCP47 ID, direction and fallback; Urdu/Arabic RTL, English/Spanish/Dutch LTR. Use logical CSS properties, bidi isolation for numbers/IDs, translated validation and accessible labels; currency is business configuration, not inferred from locale. Studio may use next-intl; runtime uses a small shared message contract without importing Studio dependencies.

Profile precedence: widget explicit override > confirmed versioned business fact > template default. Record provenance and display override indicators. Snapshot resolved facts into approved widget versions. Profile changes propose draft diffs only.

Client approval is distinct from workspace pricing/publication approval: record invited identity or verified contact, version/checksum, terms/consent version and timestamp. A client cannot grant workspace permissions or publish. Any config change requires a new approval request.

Consolidate with existing discovery, renderer, rate library and profile modules; do not create duplicate engines. Priority changes beyond existing commitments need owner approval.
