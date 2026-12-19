# UI restoration implementation plan

Reference: main e4f97d6 and 2c6b022. Working branch: feat/ui-polish, starting db96bad. Owner requests visual restoration using the historical design with current real data and permissions. Existing patch files are unrelated and preserved. Tests are deferred by explicit owner instruction; no claim of complete or verified functionality.

## Comparison

The current branch already contains historical foundation, dashboard hero and real-delta card restoration. Do not overwrite those commits. Historical library CSS used a lavender gradient heading, 20px corners and spacious cards; current library CSS flattened that hierarchy. The historical snapshot also contains local persistence and older flows that must not be restored wholesale.

## Implementation sequence and acceptance

1. Shared shell: retain existing sidebar, account/workspace switching, tokens and real navigation. Align typography, page gutters, focus rings, surfaces and primary actions with the historical baseline. Preserve mobile/RTL behavior.
2. Overview: preserve current restored hero and real-delta cards; align recent tools, activity, usage and empty states with baseline spacing. Keep actual API totals, loading, retry and role-aware creation.
3. Tools: restore library heading and card spacing; retain live search, sort, pagination, selection, edit, simulation, duplicate, archive, restore and deletion. Audit all existing detail/editor links and id routes before adding slug routes; never invent a slug lookup unsupported by the API.
4. Analytics: restore chart/report hierarchy and date/filter controls using actual available metrics. Preserve empty, unavailable and loading states; never synthesize charts or activity.
5. Settings: align business, team, preferences and integrations with historical tabs/cards. Preserve validation, permissions, unsaved state and destructive confirmations.
6. Plans/billing: restore plan comparison, interval choice, invoices and provider actions. Keep permissions, checkout confirmation and explicit unconfigured-provider states. Add requested route aliases to the existing connected screens.
7. Completion review: inspect each page and modal against owner screenshots when supplied; complete keyboard, responsive and RTL details. Record unresolved provider/backend constraints rather than display fake success.

## Implemented in this pass

- Historical lavender library heading, spacious cards/filter surfaces and explicit keyboard focus styling restored around existing actions.
- /overview, /viewplans and /billings forward validated workspace context to connected pages. Plans alias selects the existing Plans tab. Auth return-path allowlist includes those aliases.

## Earlier deferred work

At the earlier checkpoint, detailed analytics/settings/billing visual restoration, nested tool route audit and screenshot comparison remained. No tests, build, lint, browser automation or deployment run for this pass. Runtime behavior and visual appearance are not yet verified.

## Implementation continuation

Implemented: real analytics portfolio metric cards; detailed customer analytics surfaces and RTL table alignment; settings section hierarchy, responsive navigation and danger surface; billing plan/invoice hierarchy and labelled section controls; connected editor configuration surfaces; /tools/[id] forwards validated IDs to the existing authorized detail flow. Alias routes are included in the page guard.

Existing operations and permissions are retained. Unknown slugs return not-found; no unverified private-tool slug lookup was introduced. Screenshot comparison and runtime verification remain deferred. No tests, lint, build or browser runs performed at owner request. This is not a claim of 100% working behavior.

## Final implementation

Overview hero, recent-tool list and setup checklist now share the restored spacing and card hierarchy. Analytics, settings, billing and connected editor presentation are implemented. Nested /tools/[id] and edit/preview/publish entries accept IDs or slugs. Slugs resolve by exact match through the existing tenant-authorized paginated API, with cancellation, retry, missing-tool feedback and a bounded search. Existing schema editing, simulations, saving and publishing actions remain authoritative.

Frontend integration retains the restored AppShell rather than the superseded horizontal navigation. Merge conflict markers were removed. Typecheck, production build and focused lint passed; broad lint reports five existing warnings. Owner requested final verification rather than repeated builds during implementation. No hosted billing transaction, production deployment or remote push performed. Owner screenshot comparison and hosted end-to-end verification are not claimed.

Final auth verification: 20 existing cases passed in the full run. The new alias guard case initially expected 307 instead of the existing 303 contract; after correcting that expectation, its targeted rerun passed. All 21 distinct cases passed across those runs. Hosted persistence, live payment and screenshot approval remain outside this targeted run.
