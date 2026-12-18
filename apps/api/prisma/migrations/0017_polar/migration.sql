ALTER TABLE billing_subscriptions ALTER COLUMN provider_version TYPE bigint;
CREATE FUNCTION buildkit_private.billing_workspace_context(target uuid) RETURNS TABLE("workspaceId" uuid,"userId" uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT w.id,m.user_id FROM public.workspaces w JOIN public.memberships m ON m.workspace_id=w.id JOIN public.users u ON u.id=m.user_id JOIN public.billing_subscriptions s ON s.workspace_id=w.id WHERE w.id=target AND w.status='active' AND s.provider='polar' AND m.role='owner' AND m.status='active' AND u.disabled_at IS NULL ORDER BY m.created_at,m.id LIMIT 1
$$;
REVOKE ALL ON FUNCTION buildkit_private.billing_workspace_context(uuid) FROM PUBLIC;
CREATE INDEX team_invitations_delivery_due ON team_invitations(delivery_status,next_attempt_at);
