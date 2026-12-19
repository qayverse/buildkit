-- Lock a current team account without granting callers UPDATE on other users.
CREATE FUNCTION buildkit_private.lock_team_account(target uuid,account uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE active_id uuid;
BEGIN
 IF buildkit_private.member_role(target) NOT IN('owner','admin') OR buildkit_private.member_role(target) IS NULL THEN RETURN false; END IF;
 SELECT u.id INTO active_id FROM public.users u JOIN public.memberships m ON m.user_id=u.id WHERE u.id=account AND u.disabled_at IS NULL AND m.workspace_id=target AND m.status='active' FOR SHARE OF u;
 RETURN active_id IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION buildkit_private.lock_team_account(uuid,uuid) FROM PUBLIC;
