# Open demo

Apply migration 0024_open_demo before releasing the API, then release Studio. All workspaces share the same database switch. No account list is required. The Studio notice is dismissed for the tab session. Published customer pages stay unchanged.

Plan quotas for workspaces, tools, publishing, AI credits and inquiries are suspended. Usage counters continue. Team membership still has the separate platform ceiling of 50. Permissions, validation, abuse protection and provider availability still apply. New checkouts are blocked. Existing external subscriptions are not cancelled or paused by this switch. Review any active subscriptions separately before launch.

To restore plan checks, validate the production catalogue and billing provider, then have the database owner run the following in a follow-up migration. Existing tools remain intact. Refresh Studio after switching.

```sql
CREATE OR REPLACE FUNCTION buildkit_private.demo_mode() RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT false $$;
```

Before rollout, verify a free workspace can publish a second tool, create beyond its previous cap and record an inquiry. Confirm another workspace cannot edit those tools. Check notice dismissal, blocked checkout and restored limits in an isolated environment.
