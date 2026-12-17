# Template engine

Status: proposed specification; approval pending. No implementation exists.

Industry identifies business context; problem describes friction; objective describes the outcome; capability identifies calculate/quote/recommend/etc.; pattern is a reusable engine operation; template composes these patterns; template version is immutable; questionnaire gathers authoring facts; business configuration binds approved values; widget is a customer's instantiated experience.

TemplateVersion record: templateId, semver, industryIds, problemIds, objectiveIds, requiredCapabilities, requiredOperators, questionnaireVersion, businessConfigSchema, customerInputSchema, baseWidgetConfig, defaultLayout, outputConfig, conversionActions, requiredData[], optionalData[], validationRules[], domainDisclaimerKeys[], fixtures[], minEngineVersion, status. Every template fixture includes expected result and an independent reviewer. Template registry is first-party only; no executable plugins.

FR-19 can reuse existing compatibility predicates and ranking. Offer only approved add-ons, explain the reason and price delta, and require explicit selection. Declining leaves the base quote intact. No extra recommendation service is needed.

Instantiation copies the exact template version into a draft, binds business answers, retains lineage and validates missing facts. Hundreds of templates are data variations over shared operators/components. Do not fork source code per template. Updating a template never silently modifies existing widgets; offer a diff/new draft and require approval. Catalogue publishing is a privileged reviewed action.
