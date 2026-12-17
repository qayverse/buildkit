# Discovery engine

Status: proposed specification; approval pending. No implementation exists.

FR-14, FR-15 and FR-18 share one discovery session. For FR-22 resolve each fact from an explicit widget override, then a confirmed profile value, then a template default. Show its source and freeze resolved values at version creation. Profile edits only propose draft changes.

Discovery is a versioned acyclic question graph with stable question IDs, typed answer schemas, predicates, required/optional flags and provenance. Start with business problem/objective before asking for widget type. Ask rate basis, options, exceptions, units, taxes, exclusions, lead goal and expected example outputs.

Recommendation is deterministic: filter templates by required capability/data availability/domain exclusions; score objective fit 50%, industry fit 20%, supplied data 20%, complexity fit 10%; break ties by template ID. Weights are proposed product policy requiring validation. Explain the top 3 recommendations and allow manual selection. AI only helps interpret free text.

Persist answers and questionnaire version in DiscoverySession with revision. Autosave with If-Match; resume only within authenticated workspace. Reuse business profile facts by explicit confirmation with source/date. Changed answers invalidate dependent questions/config values; retain history, exclude inactive answers from generated config. Skip irrelevant questions; always show a summary of assumptions and unresolved required data. AI outage leaves this entire flow functional.
