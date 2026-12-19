CREATE UNIQUE INDEX analytics_session_once ON analytics_events(widget_id,event_type,session_key) WHERE session_key IS NOT NULL AND event_type IN('view','start');
-- Only an aggregate is returned. FORCE RLS remains enabled on leads.
CREATE FUNCTION buildkit_private.lead_count(target uuid,after_date timestamptz,before_date timestamptz,target_widget uuid) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE member_id uuid; answer bigint;old_user text:=coalesce(current_setting('app.user_id',true),'');old_workspace text:=coalesce(current_setting('app.workspace_id',true),'');
BEGIN
 IF buildkit_private.member_role(target) IS NULL OR old_workspace<>target::text THEN RETURN 0;END IF;
 SELECT m.user_id INTO member_id FROM public.memberships m JOIN public.workspaces w ON w.id=m.workspace_id JOIN public.users u ON u.id=m.user_id WHERE m.workspace_id=target AND m.status='active' AND m.role IN('owner','admin','editor') AND w.status='active' AND u.disabled_at IS NULL ORDER BY m.created_at,m.id LIMIT 1;
 IF member_id IS NULL THEN RETURN 0;END IF;
 PERFORM set_config('app.user_id',member_id::text,true),set_config('app.workspace_id',target::text,true);
 SELECT count(*) INTO answer FROM public.leads WHERE workspace_id=target AND(after_date IS NULL OR created_at>=after_date) AND(before_date IS NULL OR created_at<before_date) AND(target_widget IS NULL OR widget_id=target_widget);
 PERFORM set_config('app.user_id',old_user,true),set_config('app.workspace_id',old_workspace,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('app.user_id',old_user,true),set_config('app.workspace_id',old_workspace,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION buildkit_private.lead_count(uuid,timestamptz,timestamptz,uuid) FROM PUBLIC;
