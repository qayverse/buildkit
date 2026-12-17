# Studio dashboard and onboarding review

18 December 2026. Public material only. Mobbin exposed flow summaries. Paid screens and authenticated competitor checkout were unavailable. These are design observations, with no usability or conversion claims.

| Source | Observed pattern | Studio decision |
| --- | --- | --- |
| [Mobbin onboarding index](https://mobbin.com/explore/web/flows/onboarding-form) | Typeform moves from account setup to creation and workspace. Jobber collects business context before its dashboard. | Keep setup resumable from the workspace, request business context once, and show a customer test before saving. |
| [Typeform Home](https://help.typeform.com/hc/en-us/articles/49202834350228-Your-Home-page-dashboard) | Its add-on dashboard puts recent performance cards above deeper analysis and links forms to insights. | Give overview cards a period selector and a drill-down to individual tools. Keep draft work visible even with zero traffic. |
| [Tally workspaces](https://tally.so/help/workspaces) | The sidebar groups workspaces. Extra workspaces and folders are Pro features. Downgrade guidance offers consolidation. | Keep workspace settings in reach. Show the local scope beside the account and let users hide sample data. Keep existing drafts accessible. |
| [Fillout pricing](https://support.fillout.com/pricing) | The comparison surface shows included usage, premium differences and monthly versus annual billing. | Plan and usage shows what users can do today. Once entitlements and pricing are approved, show the actual limit at the affected action, compare plans and preserve progress on dismissal. |

The common pattern is a short path from context to a useful first action. BuildKit connects business profile, template selection, rate or threshold entry, test and draft creation. The [earlier research](public-reference-research.md) explains named steps, branching and approval review. The customer test uses illustrative local rules. Live publishing needs the shared engine and exact-version approval.

## Verification path

Use a clean browser profile. Choose Create tool, continue from business setup, reload on the template screen and verify the selected template survives. With Printing quote check 100 copies at $0.20 plus $10 produces $30.00. Save, reopen and retest. Check invalid amounts, keyboard navigation, narrow screens, filtering, sample visibility and concurrent changes. Real identity, tenant isolation, remote storage, customer data and paid upgrades require separate integration tests.
