# Studio product guide

Studio help destination for signed-in users. Keep Create tool, first-tool onboarding, setup progress and their routes unchanged. Open Product guide from the lower sidebar or workspace search. Do not link help to onboarding.

## Experience

Open a searchable guide index from the lower sidebar or workspace search. Use a dedicated /workspaces/guide route with a validated workspace ID and stable article slugs. Offer a workspace picker when needed. Each article starts with a goal, required role and expected result, followed by numbered steps, a real screenshot, recovery advice and a link to the relevant screen. Links should never submit changes. Use a tool picker where a tool ID is needed. Preserve the editor leave warning.

## Article sequence

1. Choose a workspace. Explain owned versus shared workspaces, plan limits and switching accounts.
2. Start a tool. Compare templates and blank tools. Point to the existing Create tool action. Explain what is saved at each step.
3. Edit and test. Cover fields, rules, appearance, private simulations, manual save, discard, checkpoints and conflicts.
4. Publish and share. Review approval roles, capacity, branding, private review expiry, public links, allowed HTTPS origins, embeds, updates and unpublishing.
5. Follow up on leads. Identify the source tool, filter the inbox, record outcomes and configure email alerts.
6. Interpret analytics. Explain date filters, views, starts, calculations, submissions, consent and unavailable geography. Separate workspace activity from customer analytics.
7. Manage a team. Cover invitations, roles, last-owner protection, business values, draft impact review and version history.
8. Connect Slack or HTTPS webhooks. Explain event selection, testing, delivery failures, signing keys and redaction. Never include a real secret.
9. Manage billing and settings. Cover usage resets, monthly versus annual pricing, White-label requests, invoices, personal preferences and permanent deletion. Mark unavailable features clearly.

## Delivery and acceptance

- First review article copy against current UI, roles and plan rules. Use local content, accessible headings, alt text and keyboard navigation. Include a no-results state and a clear search reset.
- Validate article links across owner, admin, editor and analyst roles. Reject invalid and foreign workspace or tool IDs. Keep private data out of help content and URLs.
- Check narrow screens, both themes, collapsed navigation, Back, bookmarked articles and unsaved edits. Verify existing onboarding still starts only from its intended entry points.
- Release the guide link after these checks pass. Remove the link if help needs rollback. No change to onboarding or stored drafts is required.

## Maintenance

Update articles in `apps/studio/src/app/workspaces/guide/articles.ts` and replace screenshots in `apps/studio/public/guide` using sample data only. Run `apps/studio/tests/product-guide.spec.ts` against a local Studio before release. Check permission changes separately with real role assignments in a test workspace.
