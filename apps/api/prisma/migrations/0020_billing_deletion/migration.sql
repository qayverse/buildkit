CREATE OR REPLACE FUNCTION buildkit_private.confirm_data_deletion(request_id uuid,hash text,confirmation text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE d record; w record; caller uuid:=buildkit_private.user_id();
BEGIN
 SELECT * INTO d FROM public.data_deletion_requests WHERE id=request_id AND user_id=caller FOR UPDATE;
 IF NOT FOUND OR d.token_hash<>hash THEN RAISE EXCEPTION 'Invalid deletion request' USING ERRCODE='BK403'; END IF;
 IF d.status IN('queued','retry','completed') THEN RETURN d.status;END IF;
 IF d.status<>'pending' OR d.expires_at<now() THEN RAISE EXCEPTION 'Expired deletion request' USING ERRCODE='BK410';END IF;
 IF d.scope='workspace' THEN
  SELECT * INTO w FROM public.workspaces WHERE id=d.workspace_id FOR UPDATE;
  IF w.status<>'active' OR NOT EXISTS(SELECT 1 FROM public.memberships WHERE workspace_id=w.id AND user_id=caller AND role='owner' AND status='active') THEN RAISE EXCEPTION 'Owner required' USING ERRCODE='BK403';END IF;
  IF EXISTS(SELECT 1 FROM public.billing_subscriptions WHERE workspace_id=w.id AND provider_version>0 AND plan_id<>'free' AND status IN('active','past_due','unpaid') AND current_period_end>now() AND NOT cancel_at_period_end) THEN RAISE EXCEPTION 'Cancel the paid subscription before deleting this workspace' USING ERRCODE='BK409';END IF;
  IF EXISTS(SELECT 1 FROM public.billing_operations o JOIN public.billing_subscriptions s ON s.workspace_id=o.workspace_id WHERE o.workspace_id=w.id AND s.provider='polar' AND o.status IN('preparing','ready','uncertain')) THEN RAISE EXCEPTION 'Resolve the pending Polar checkout before deleting this workspace' USING ERRCODE='BK409';END IF;
  IF confirmation<>w.name THEN RAISE EXCEPTION 'Type the workspace name to confirm' USING ERRCODE='BK409';END IF;
  UPDATE public.data_deletion_requests SET payload=jsonb_build_object('files',(SELECT coalesce(jsonb_agg(storage_key),'[]') FROM public.document_upload_jobs WHERE workspace_id=w.id)) WHERE id=d.id;
  INSERT INTO public.workspace_events(id,workspace_id,actor_user_id,action,entity_type,summary) VALUES(gen_random_uuid(),w.id,caller,'workspace.deletion_requested','workspace','Owner confirmed workspace deletion');
  UPDATE public.workspaces SET status='deleting',deletion_requested_at=now() WHERE id=w.id;
 ELSE
  IF confirmation<>'DELETE' THEN RAISE EXCEPTION 'Type DELETE to confirm' USING ERRCODE='BK409';END IF;
  PERFORM 1 FROM public.users WHERE id=caller FOR UPDATE;
  IF EXISTS(SELECT 1 FROM public.memberships WHERE user_id=caller AND status='active' AND role='owner') THEN RAISE EXCEPTION 'Transfer ownership or delete owned workspaces before deleting your account' USING ERRCODE='BK409';END IF;
  UPDATE public.users SET disabled_at=now() WHERE id=caller;
 END IF;
 UPDATE public.data_deletion_requests SET status='queued',next_attempt_at=now() WHERE id=d.id;
 RETURN 'queued';
END $$;


REVOKE ALL ON FUNCTION buildkit_private.confirm_data_deletion(uuid,text,text) FROM PUBLIC;
