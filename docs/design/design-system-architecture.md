# Design system and research strategy

Status: proposed architecture; owner approval pending. Targets are not measured results.

Mobbin was attempted on 2026-12-18 and required a paid plan. No Mobbin screen was inspected. Initial public-source research is recorded in [public-reference-research.md](public-reference-research.md). The first UI blueprint and its implementation sequence are in the [phased plan](../product/phased-implementation-plan.md). Detailed screen design remains future work.

| Journey | Research question | Planned comparison / rationale |
| --- | --- | --- |
| Business onboarding | How to collect business facts without a long setup wall? | Compare progressive onboarding and resumable checklists |
| Template discovery | How to describe business problems instead of technical widgets? | Compare category browsing, filtering and explained recommendations |
| Guided questionnaire | How to show conditional progress and reused answers? | Compare branching forms with summary confirmation |
| Editor | How to separate business rules from visual settings? | Compare property panels and inline validation |
| Document review | How to make uncertain extraction reviewable? | Compare source/result panes and cell-level provenance |
| Live preview | How to expose invalid inputs and draft status? | Compare linked editor/preview and responsive controls |
| Publishing | How to make exact-version approval explicit? | Compare review-diff-confirm flows and rollback histories |
| Leads | How to prioritize action without exposing too much PII? | Compare compact tables and role-specific detail panes |
| Analytics | How to connect usage to business outcomes? | Compare funnel summaries and contextual empty states |

Future research must inspect multiple accessible references per journey, record canonical links and observations separately from proposed adaptations. Vendor behavior descriptions alone do not establish visual quality or usability. The owner subsequently authorized an initial [UI/UX implementation plan](ui-ux-implementation-plan.md) and product UI preview; visual design remains subject to review.

## Studio and runtime boundaries

Use Tailwind tokens and reviewed shadcn/ui and Radix controls. Prefer Lucide icons with accessible text. Introduce Motion only for useful feedback that respects reduced motion. React Hook Form owns form inputs, TanStack Query owns server responses, and Zustand is reserved for shared transient editor state. Avoid mirroring drafts across stores. Studio may use next-intl. Test RTL and LTR in the same renderer, including mixed-direction amounts and long translated labels.

## Tokens and components
Semantic tokens: surface/default/raised, text/primary/muted, border/default, action/primary, feedback/error/success/warning, focus/ring; typography roles body/label/title/numeric; spacing4/8/12/16/24/32; radius small/medium; motion durations with reduced-motion fallback. Exact palette/typeface await visual design. Theme overrides pass contrast validation and cannot inject CSS.

Registry: field shell, numeric input, select, radio group, stepper, validation summary, result block, comparison table, source-cell review, revision badge, approval summary, publish receipt and empty/error/loading states. Reuse Radix primitives where justified; copied components receive ownership and test coverage. No arbitrary per-template components.

Target [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/), keyboard completion, visible focus, text alternatives, accessible numeric input, error association and polite debounced result announcements. Tables require headers; charts include tabular alternative. Layout starts at320px, use content-driven breakpoints and max-width for readable forms, 200% zoom and reduced motion. Do not rely on color alone. Avoid decorative gradients/glass/cards or oversized headings that obscure business tasks. Detailed screen layouts and final branding are deliberately not produced here.
