# Workspace creation limits

GET /api/v1/workspaces includes creationQuota with tier, used, limit and an optional billingWorkspace for the current account. Counts include active owner memberships in active workspaces across all pages. The highest effective tier wins. Limits are Free 1, Creator 3, Business 10, Agency 25 and White-label 50. Each new workspace starts on Free. Existing workspaces remain accessible after a downgrade.

POST /api/v1/workspaces locks creation per owner inside the transaction, then checks the same quota. A full account receives HTTP 409 with WORKSPACE_LIMIT_REACHED. Deploy the API before Studio to enable the usage indicator. No schema change is needed. Reverting the application removes the creation check without deleting workspaces.

Regression checks for a test database

- Create the first Free workspace, then check that a second attempt fails. Try two simultaneous requests with different slugs and one slot remaining. Only one should succeed.
- Verify another owner's paid workspace does not raise a guest's quota. Reject unauthenticated creation. Verify usage on later directory pages.
- Check each tier boundary, expired subscriptions, deletion and downgrade. Verify the UI still opens existing workspaces at capacity and links to billing for an owned workspace.
