ALTER TABLE workspaces ADD COLUMN created_by_user_id uuid;
CREATE FUNCTION buildkit_private.unclaimed(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.memberships m WHERE m.workspace_id=target)
$$;
REVOKE ALL ON FUNCTION buildkit_private.unclaimed(uuid) FROM PUBLIC;
DROP POLICY workspace_read ON workspaces;
CREATE POLICY workspace_read ON workspaces FOR SELECT USING (
  buildkit_private.member_role(id) IS NOT NULL OR
  (created_by_user_id=buildkit_private.user_id() AND buildkit_private.unclaimed(id))
);
DROP POLICY workspace_create ON workspaces;
CREATE POLICY workspace_create ON workspaces FOR INSERT WITH CHECK (
  created_by_user_id=buildkit_private.user_id()
);
