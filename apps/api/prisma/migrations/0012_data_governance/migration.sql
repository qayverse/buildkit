-- Explicit owner-confirmed deletion; receipts survive to make cleanup retryable.
CREATE FUNCTION buildkit_private.confirm_data_deletion(request_id uuid,hash text,confirmation text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE d record; w record; caller uuid:=buildkit_private.user_id();
BEGIN
 SELECT * INTO d FROM public.data_deletion_requests WHERE id=request_id AND user_id=caller FOR UPDATE;
 IF NOT FOUND OR d.token_hash<>hash THEN RAISE EXCEPTION 'Invalid deletion request' USING ERRCODE='BK403'; END IF;
 IF d.status IN('queued','retry','completed') THEN RETURN d.status;END IF;
 IF d.status<>'pending' OR d.expires_at<now() THEN RAISE EXCEPTION 'Expired deletion request' USING ERRCODE='BK410';END IF;
 IF d.scope='workspace' THEN
  SELECT * INTO w FROM public.workspaces WHERE id=d.workspace_id FOR UPDATE;
  IF w.status<>'active' OR NOT EXISTS(SELECT 1 FROM public.memberships WHERE workspace_id=w.id AND user_id=caller AND role='owner' AND status='active') THEN RAISE EXCEPTION 'Owner required' USING ERRCODE='BK403';END IF;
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
CREATE FUNCTION buildkit_delivery.claim_deletion(batch_size integer) RETURNS TABLE(id uuid,lease_token uuid,attempts integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 RETURN QUERY WITH due AS(SELECT d.id FROM public.data_deletion_requests d WHERE d.attempts<5 AND((d.status IN('queued','retry') AND d.next_attempt_at<=now()) OR(d.status='processing' AND d.lease_expires_at<now())) ORDER BY d.created_at,d.id FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(batch_size,5))) UPDATE public.data_deletion_requests d SET status='processing',attempts=d.attempts+1,lease_token=gen_random_uuid(),lease_expires_at=now()+interval '5 minutes' FROM due WHERE d.id=due.id RETURNING d.id,d.lease_token,d.attempts;
END $$;
CREATE FUNCTION buildkit_delivery.deletion_payload(job_id uuid,lease uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('scope',scope,'user_id',user_id,'workspace_id',workspace_id,'files',coalesce(payload->'files','[]')) FROM public.data_deletion_requests WHERE id=job_id AND lease_token=lease AND status='processing' AND lease_expires_at>now()
$$;
CREATE POLICY confirmed_owner_delete ON notification_outbox FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON lead_notes FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON leads FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON analytics_events FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON preview_tokens FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON client_approval_requests FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON widget_versions FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON widgets FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON rate_card_versions FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON document_upload_jobs FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON rate_cards FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON ai_usage_events FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON template_favorites FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON discovery_sessions FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON business_profile_versions FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON business_profiles FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON webhook_deliveries FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON webhook_endpoints FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON team_invitations FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON notification_preferences FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY confirmed_owner_delete ON workspace_events FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
CREATE FUNCTION buildkit_delivery.finish_deletion(job_id uuid,lease uuid,succeeded boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE d record; old_user text:=coalesce(current_setting('app.user_id',true),'');old_workspace text:=coalesce(current_setting('app.workspace_id',true),'');
BEGIN
 SELECT * INTO d FROM public.data_deletion_requests WHERE id=job_id AND lease_token=lease AND status='processing' AND lease_expires_at>now() FOR UPDATE;
 IF NOT FOUND THEN RETURN;END IF;
 IF NOT succeeded THEN UPDATE public.data_deletion_requests SET status=CASE WHEN attempts>=5 THEN 'failed' ELSE 'retry' END,next_attempt_at=now()+make_interval(secs=>least(3600,power(2,attempts)::integer*5)),lease_expires_at=NULL WHERE id=d.id;RETURN;END IF;
 PERFORM set_config('app.user_id',d.user_id::text,true),set_config('app.workspace_id',coalesce(d.workspace_id::text,''),true);
 IF d.scope='workspace' THEN
  PERFORM 1 FROM public.workspaces WHERE id=d.workspace_id AND status='deleting' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Deletion state changed';END IF;
  IF NOT EXISTS(SELECT 1 FROM public.memberships WHERE workspace_id=d.workspace_id AND user_id=d.user_id AND role='owner' AND status='active') THEN RAISE EXCEPTION 'Owner authorization changed';END IF;
  -- Active is visible only inside this locked transaction, so existing FORCE RLS
  -- executes as the confirmed owner. No RLS control is disabled or bypassed.
  UPDATE public.workspaces SET status='active' WHERE id=d.workspace_id;
  DELETE FROM public.notification_outbox WHERE workspace_id=d.workspace_id;
  DELETE FROM public.lead_notes WHERE workspace_id=d.workspace_id;
  DELETE FROM public.leads WHERE workspace_id=d.workspace_id;
  DELETE FROM public.analytics_events WHERE workspace_id=d.workspace_id;
  DELETE FROM public.preview_tokens WHERE workspace_id=d.workspace_id;
  DELETE FROM public.client_approval_requests WHERE workspace_id=d.workspace_id;
  DELETE FROM public.widget_versions WHERE workspace_id=d.workspace_id;
  DELETE FROM public.widgets WHERE workspace_id=d.workspace_id;
  DELETE FROM public.rate_card_versions WHERE workspace_id=d.workspace_id;
  DELETE FROM public.document_upload_jobs WHERE workspace_id=d.workspace_id;
  DELETE FROM public.rate_cards WHERE workspace_id=d.workspace_id;
  DELETE FROM public.ai_usage_events WHERE workspace_id=d.workspace_id;
  DELETE FROM public.template_favorites WHERE workspace_id=d.workspace_id;
  DELETE FROM public.discovery_sessions WHERE workspace_id=d.workspace_id;
  DELETE FROM public.business_profile_versions WHERE workspace_id=d.workspace_id;
  DELETE FROM public.business_profiles WHERE workspace_id=d.workspace_id;
  DELETE FROM public.webhook_deliveries WHERE workspace_id=d.workspace_id;
  DELETE FROM public.webhook_endpoints WHERE workspace_id=d.workspace_id;
  DELETE FROM public.team_invitations WHERE workspace_id=d.workspace_id;
  DELETE FROM public.notification_preferences WHERE workspace_id=d.workspace_id;
  DELETE FROM public.workspace_events WHERE workspace_id=d.workspace_id;
  DELETE FROM public.memberships WHERE workspace_id=d.workspace_id;
  DELETE FROM public.workspaces WHERE id=d.workspace_id;
 ELSE
  PERFORM 1 FROM public.users WHERE id=d.user_id AND disabled_at IS NOT NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account deletion state changed';END IF;
  DELETE FROM public.notification_outbox WHERE preference_id IN(SELECT id FROM public.notification_preferences WHERE user_id=d.user_id);
  DELETE FROM public.notification_preferences WHERE user_id=d.user_id;
  DELETE FROM public.template_favorites WHERE user_id=d.user_id;
  UPDATE public.memberships SET status='disabled',revision=revision+1 WHERE user_id=d.user_id;
  UPDATE public.users SET email=NULL,display_name=NULL,preferences='{}',revision=revision+1 WHERE id=d.user_id;
 END IF;
 UPDATE public.data_deletion_requests SET status='completed',payload='{}',token_hash='',lease_token=NULL,lease_expires_at=NULL,completed_at=now() WHERE id=d.id;
 PERFORM set_config('app.user_id',old_user,true),set_config('app.workspace_id',old_workspace,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('app.user_id',old_user,true),set_config('app.workspace_id',old_workspace,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION buildkit_private.confirm_data_deletion(uuid,text,text) FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA buildkit_delivery FROM PUBLIC;
