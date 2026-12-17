# Universal Widget Schema

Status: proposed specification; approval pending. No implementation exists.

## Normative record model
Schema version 1.0.0 uses strict JSON records: unknown fields fail except in the namespaced extensions map. Fields below are required unless marked ?. Empty collections are explicit. References use stable IDs, not labels or array positions. Decimal values use the typed representation in [rules engine](rules-engine.md).

| Record | Required fields and constraints |
| --- | --- |
| WidgetConfig | schemaVersion:semver, engineVersion:semver, metadata:Metadata, capabilities:Capability[], business:Business, inputs:Input[], tables:Table[], dataSources:DataSource[], computed:Computed[], flow:Flow, outputs:Output[], layout:Layout, theme:Theme, actions:Action[], leadCapture:LeadPolicy, localization:Localization, accessibility:A11y, provenance:SourceRef[], compatibility:Compatibility, extensions:map |
| Metadata | title:string 1–120, description:string <=2000, templateId:ID?, templateVersion:semver?, domainReview:string?; no tenant IDs |
| Capability | enum calculate, quote, recommend, compare, assess, quiz; nonempty unique list |
| Business | currency:3 uppercase letters, rounding:{scale:integer 0–4,mode:HALF_UP/HALF_EVEN,stage:line/output}, values:map of typed Value, terms:string <=4000, quoteTtlSeconds:integer 60–604800 |
| Input | id:ID, valueType:Type, labelKey:string, required:boolean, validation:{min?:decimal,max?:decimal,maxLength?:integer,enumIds?:ID[],unit?:ID}, default?:Value, visibleWhen?:Expr, classification:public/confidential, helpKey?:string |
| Table | id:ID, columns:{id,type,unit?,currency?}[], keyColumns:ID[], rows:Value[][], classification:public/confidential, rateCardVersionId?:UUID; unique tuple keys |
| DataSource | id:ID, kind:snapshot, snapshotId:UUID, sha256:hex64, effectiveAt:instant, expiresAt:instant?, classification:public/confidential; no arbitrary URLs |
| Computed | id:ID, valueType:Type, expression:Expr, classification:public/confidential; inferred dependencies cannot downgrade secrecy |
| Flow | start:ID, steps:Step[]; Step={id,titleKey,inputIds:ID[],next:{when?:Expr,stepId:ID}[]}; final step has empty next |
| Output | id:ID, kind:value/recommendation/comparison/table/chart, sourceId:ID, labelKey:string, format:{style:plain/currency/percent/unit,scale:integer}, disclose:boolean, columns?:ID[], chart?:{kind:bar/line, x:ID,y:ID} |
| Layout | kind:stack/sections, items:{id,kind:input/output/text/step,refId?:ID,textKey?:string}[]; no HTML/CSS/script |
| Theme | tokenOverrides:map of allowed semantic tokens, logoAssetId?:UUID; colors validated, asset from approved store |
| Action | id:ID, kind:lead/quote/whatsapp/link, labelKey:string, target?:validated HTTPS URL or E164 number, enabledWhen?:Expr |
| LeadPolicy | enabled:boolean, fields:email/name/phone[], consentTextKey?:string, purposeKey?:string; enabled requires purpose and consent policy |
| Localization | defaultLocale:BCP47, supportedLocales:BCP47[], messages:map(locale -> key -> plain string), timezone:IANA; locale fallback to default |
| A11y | titleKey:string, resultAnnouncement:polite/off, descriptionKey?:string; labels required, no raw ARIA injection |
| SourceRef | id:ID, documentId:UUID, documentHash:hex64, page?:integer, sheet?:string, cellRange?:string, excerptHash:hex64, reviewedBy:UUID?, reviewedAt:instant? |
| Compatibility | minRendererVersion:semver, operatorSetVersion:semver, requiredExtensions:string[] |
| extensions | map of reverse-domain namespace -> {version:semver,payload:JSON}; unregistered required extension rejects publication |

Type = decimal, money(currency), quantity(unit), boolean, string, enum(allowed IDs), date, instant, bounded table(column types). References/conditional expressions follow the engine grammar. Recommendations derive stable candidate IDs from filter/rank computed nodes; comparisons derive a typed table, never HTML.

## Localization

Resolve stable message IDs using the shared locale registry. Start with English, Urdu, Spanish, Dutch and Arabic support in the contract. Apply locale direction to layout and isolate numbers and identifiers in mixed-direction text. Parse localized input once at the boundary. Store canonical decimal strings, dates and currency independently of presentation. Locale changes cannot alter the calculation graph or a quoted amount.

## Five representations of one version

Only the draft and frozen configuration need complete persisted records. The server calculation view is derived from the frozen configuration. The public projection is a rebuildable output. Keep permissions in relational membership and approval data.
1. AuthoringEnvelope: {workspaceId,widgetId,draftRevision,config,privateNotes,validationIssues}; mutable, authenticated only.
2. ApprovedVersion: {id,workspaceId,widgetId,config,configChecksum,schemaVersion,engineVersion,createdBy,createdAt}; immutable full configuration plus pinned rate/snapshot values.
3. PublicProjection: {versionId,checksum,rendererVersion,metadata,publicInputs,publicComputed,publicTables,flow,outputs,layout,theme,actions,leadCapture,localization,accessibility,serverOutputIds}; construct by allowlist and closure analysis. No private rules, ownership IDs or provenance.
4. ServerCalculationConfig: immutable full engine inputs/tables/expressions and snapshot bindings, retrievable only through workspace-aware repositories.
5. AuthorizationMetadata: workspace/membership/role, approval actor and permissions; relational records, never editable schema claims.

Approval signs the complete version checksum, not merely the public projection. Canonical hash uses sorted object keys, preserved array order, normalized decimals and UTF-8 SHA-256; define canonical serialization fixtures before implementation. Public checksum hashes only the public artifact; store both distinctly.

## Validation and evolution
Input.validation also supports integer:boolean (default false) for discrete quantities. Comparison outputs may bind a computed comparison table or a public-safe table assembled from named computed scalar results; columns must have identical units/currencies for comparison. Recommendation outputs bind stable candidate IDs, with labels supplied by localization; they never render model-written HTML. A no-match/review-required result must be explicit.

Pipeline: JSON bounds -> strict schema -> IDs/refs -> type/unit inference -> graph cycles -> flow reachability and termination -> privacy closure -> static cost -> template constraints -> domain fixtures -> human approval. Flow graph is acyclic in v1, every reachable nonterminal node has deterministic exhaustive routing (ordered predicates plus final default). Hidden inputs are excluded from current evaluation and required checks; old stored answers can remain in editor history but are not silently used.

Limits and errors are normative in the engine document. Schema patch fixes documentation only; minor adds optional fields with defaults; major changes semantics. Any arithmetic behavior change requires a new engine version even if schema shape is unchanged. Migrate by pure version-to-version transform into a new draft, retain original, record migration provenance, rerun fixtures and require new approval. Never rewrite an approved version. Unsupported versions fail closed; do not guess. Extensions cannot introduce executable code, networking or bypass resource limits.

## Examples
[Ten representative specifications](widget-examples.md) use this record model and grammar. They are authoring specifications with synthetic values, not business-approved rates. Later operators explicitly block MVP publication.
