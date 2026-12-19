CREATE OR REPLACE FUNCTION buildkit_delivery.claim(batch_size integer) RETURNS TABLE(id uuid,lease_token uuid,attempts integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.notification_outbox o SET status='cancelled' WHERE kind='lead' AND status IN('pending','retry','queued') AND NOT EXISTS(
 SELECT 1 FROM public.notification_preferences p JOIN public.workspaces w ON w.id=p.workspace_id JOIN public.memberships m ON m.workspace_id=p.workspace_id AND m.user_id=p.user_id JOIN public.users u ON u.id=p.user_id
 WHERE p.id=o.preference_id AND p.workspace_id=o.workspace_id AND p.enabled AND w.status='active' AND m.status='active' AND m.role IN('owner','admin','editor') AND u.disabled_at IS NULL);
 RETURN QUERY WITH due AS(SELECT o.id FROM public.notification_outbox o WHERE o.kind='lead' AND o.attempts<5 AND ((o.status IN('pending','retry') AND o.next_attempt_at<=now()) OR(o.status='queued' AND o.lease_expires_at<now())) ORDER BY o.created_at,o.id FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(batch_size,20)))
 UPDATE public.notification_outbox o SET status='queued',attempts=o.attempts+1,lease_token=gen_random_uuid(),lease_expires_at=now()+interval '2 minutes' FROM due WHERE o.id=due.id RETURNING o.id,o.lease_token,o.attempts;
END $$;

CREATE FUNCTION buildkit_delivery.schedule_digests() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE p record; ending timestamptz; added integer:=0;
BEGIN
 ending:=(date_trunc('week',now() AT TIME ZONE 'UTC')+interval '9 hours') AT TIME ZONE 'UTC';
 IF ending>now() THEN ending:=ending-interval '7 days'; END IF;
 FOR p IN SELECT n.id,n.workspace_id FROM public.notification_preferences n JOIN public.memberships m ON m.workspace_id=n.workspace_id AND m.user_id=n.user_id JOIN public.workspaces w ON w.id=n.workspace_id JOIN public.users u ON u.id=n.user_id
 WHERE n.digest_enabled AND n.next_digest_at<=now() AND m.status='active' AND m.role IN('owner','admin','editor') AND w.status='active' AND u.disabled_at IS NULL ORDER BY n.next_digest_at,n.id FOR UPDATE OF n SKIP LOCKED LIMIT 20 LOOP
 INSERT INTO public.notification_outbox(id,workspace_id,preference_id,kind,dedup_key,period_start,period_end) VALUES(gen_random_uuid(),p.workspace_id,p.id,'weekly_digest',p.id::text||':'||ending::text,ending-interval '7 days',ending) ON CONFLICT(dedup_key) DO NOTHING;
 UPDATE public.notification_preferences SET next_digest_at=ending+interval '7 days' WHERE id=p.id;
 added:=added+1;
 END LOOP; RETURN added;
END $$;
CREATE FUNCTION buildkit_delivery.digest_payload(job_id uuid,lease uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r record; answer jsonb; old_user text:=coalesce(current_setting('app.user_id',true),''); old_workspace text:=coalesce(current_setting('app.workspace_id',true),'');
BEGIN
 SELECT o.*,p.user_id,p.email,p.token_version,w.name INTO r FROM public.notification_outbox o JOIN public.notification_preferences p ON p.id=o.preference_id AND p.workspace_id=o.workspace_id JOIN public.memberships m ON m.workspace_id=p.workspace_id AND m.user_id=p.user_id JOIN public.workspaces w ON w.id=o.workspace_id JOIN public.users u ON u.id=p.user_id WHERE o.id=job_id AND o.kind='weekly_digest' AND o.lease_token=lease AND o.status='queued' AND o.lease_expires_at>now() AND p.digest_enabled AND w.status='active' AND m.status='active' AND m.role IN('owner','admin','editor') AND u.disabled_at IS NULL;
 IF NOT FOUND THEN RETURN NULL; END IF;
 PERFORM set_config('app.user_id',r.user_id::text,true),set_config('app.workspace_id',r.workspace_id::text,true);
 SELECT jsonb_build_object('id',r.id,'workspace_id',r.workspace_id,'email',r.email,'preference_id',r.preference_id,'token_version',r.token_version,'name',r.name,'period_start',r.period_start,'period_end',r.period_end,'visitors',(SELECT count(DISTINCT session_key) FROM public.analytics_events WHERE workspace_id=r.workspace_id AND event_type='view' AND created_at>=r.period_start AND created_at<r.period_end),'calculations',(SELECT count(*) FROM public.analytics_events WHERE workspace_id=r.workspace_id AND event_type='calculate' AND created_at>=r.period_start AND created_at<r.period_end),'inquiries',(SELECT count(*) FROM public.leads WHERE workspace_id=r.workspace_id AND created_at>=r.period_start AND created_at<r.period_end)) INTO answer;
 PERFORM set_config('app.user_id',old_user,true),set_config('app.workspace_id',old_workspace,true); RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('app.user_id',old_user,true),set_config('app.workspace_id',old_workspace,true); RAISE;
END $$;
CREATE FUNCTION buildkit_delivery.invitation_payload(job_id uuid,lease uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('id',i.id,'email',i.email,'name',w.name,'role',i.role,'token_encrypted',i.token_encrypted) FROM public.team_invitations i JOIN public.workspaces w ON w.id=i.workspace_id JOIN public.memberships m ON m.workspace_id=i.workspace_id AND m.user_id=i.invited_by_user_id JOIN public.users u ON u.id=m.user_id WHERE i.id=job_id AND i.lease_token=lease AND i.delivery_status='queued' AND i.lease_expires_at>now() AND i.status='pending' AND i.expires_at>now() AND w.status='active' AND m.status='active' AND m.role IN('owner','admin') AND u.disabled_at IS NULL
$$;
CREATE FUNCTION buildkit_delivery.webhook_payload(job_id uuid,lease uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('id',d.id,'url',e.url,'secret_encrypted',e.secret_encrypted,'payload',d.payload) FROM public.webhook_deliveries d JOIN public.webhook_endpoints e ON e.id=d.endpoint_id AND e.workspace_id=d.workspace_id JOIN public.workspaces w ON w.id=d.workspace_id WHERE d.id=job_id AND d.lease_token=lease AND d.status='queued' AND d.lease_expires_at>now() AND e.enabled AND w.status='active'
$$;
CREATE FUNCTION buildkit_delivery.queue_webhooks() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.action NOT IN('lead.captured','widget.published','widget.unpublished','profile.updated','team.member_changed','team.invitation_accepted') THEN RETURN NEW; END IF;
 INSERT INTO public.webhook_deliveries(id,workspace_id,endpoint_id,event_id,payload)
 SELECT gen_random_uuid(),NEW.workspace_id,e.id,NEW.id,jsonb_build_object('eventId',NEW.id,'type',NEW.action,'workspaceId',NEW.workspace_id,'occurredAt',NEW.created_at,'resource',jsonb_build_object('id',NEW.entity_id,'type',NEW.entity_type)) FROM public.webhook_endpoints e WHERE e.workspace_id=NEW.workspace_id AND e.enabled AND e.events ? NEW.action ON CONFLICT(endpoint_id,event_id) DO NOTHING;
 RETURN NEW;
END $$;
CREATE TRIGGER workspace_webhooks AFTER INSERT ON workspace_events FOR EACH ROW EXECUTE FUNCTION buildkit_delivery.queue_webhooks();

CREATE FUNCTION buildkit_delivery.claim_digest(batch_size integer) RETURNS TABLE(id uuid,lease_token uuid,attempts integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 BEGIN
 UPDATE public.notification_outbox SET status='failed',lease_expires_at=NULL WHERE status='queued' AND attempts>=5 AND lease_expires_at<now();
 RETURN QUERY WITH due AS(SELECT o.id FROM public.notification_outbox o WHERE o.kind='weekly_digest' AND o.attempts<5 AND((o.status IN('pending','retry') AND o.next_attempt_at<=now()) OR(o.status='queued' AND o.lease_expires_at<now())) ORDER BY o.created_at,o.id FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(batch_size,20))) UPDATE public.notification_outbox o SET status='queued',attempts=o.attempts+1,lease_token=gen_random_uuid(),lease_expires_at=now()+interval '2 minutes' FROM due WHERE o.id=due.id RETURNING o.id,o.lease_token,o.attempts;
 END $$;

CREATE FUNCTION buildkit_delivery.claim_invitation(batch_size integer) RETURNS TABLE(id uuid,lease_token uuid,attempts integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 BEGIN
 UPDATE public.team_invitations SET delivery_status='failed',lease_expires_at=NULL WHERE delivery_status='queued' AND attempts>=5 AND lease_expires_at<now();
 RETURN QUERY WITH due AS(SELECT o.id FROM public.team_invitations o WHERE o.status='pending' AND o.expires_at>now() AND o.attempts<5 AND((o.delivery_status IN('pending','retry') AND o.next_attempt_at<=now()) OR(o.delivery_status='queued' AND o.lease_expires_at<now())) ORDER BY o.created_at,o.id FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(batch_size,20))) UPDATE public.team_invitations o SET delivery_status='queued',attempts=o.attempts+1,lease_token=gen_random_uuid(),lease_expires_at=now()+interval '2 minutes' FROM due WHERE o.id=due.id RETURNING o.id,o.lease_token,o.attempts;
 END $$;
CREATE FUNCTION buildkit_delivery.finish_invitation(job_id uuid,lease uuid,succeeded boolean,code integer DEFAULT NULL) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 UPDATE public.team_invitations SET delivery_status=CASE WHEN succeeded THEN 'delivered' WHEN attempts>=5 THEN 'failed' ELSE 'retry' END,next_attempt_at=now()+make_interval(secs=>least(3600,power(2,attempts)::integer*5)),lease_expires_at=NULL WHERE id=job_id AND lease_token=lease AND delivery_status='queued'
 $$;

CREATE FUNCTION buildkit_delivery.claim_webhook(batch_size integer) RETURNS TABLE(id uuid,lease_token uuid,attempts integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 BEGIN
 UPDATE public.webhook_deliveries SET status='failed',lease_expires_at=NULL WHERE status='queued' AND attempts>=5 AND lease_expires_at<now();
 RETURN QUERY WITH due AS(SELECT o.id FROM public.webhook_deliveries o WHERE true AND o.attempts<5 AND((o.status IN('pending','retry') AND o.next_attempt_at<=now()) OR(o.status='queued' AND o.lease_expires_at<now())) ORDER BY o.created_at,o.id FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(batch_size,20))) UPDATE public.webhook_deliveries o SET status='queued',attempts=o.attempts+1,lease_token=gen_random_uuid(),lease_expires_at=now()+interval '2 minutes' FROM due WHERE o.id=due.id RETURNING o.id,o.lease_token,o.attempts;
 END $$;
CREATE FUNCTION buildkit_delivery.finish_webhook(job_id uuid,lease uuid,succeeded boolean,code integer DEFAULT NULL) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 UPDATE public.webhook_deliveries SET status=CASE WHEN succeeded THEN 'delivered' WHEN attempts>=5 THEN 'failed' ELSE 'retry' END,next_attempt_at=now()+make_interval(secs=>least(3600,power(2,attempts)::integer*5)),lease_expires_at=NULL,http_status=code,delivered_at=CASE WHEN succeeded THEN now() ELSE NULL END WHERE id=job_id AND lease_token=lease AND status='queued'
 $$;

CREATE FUNCTION buildkit_private.unsubscribe_channel(target uuid,version integer,channel text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE changed integer;
BEGIN
 IF channel NOT IN('lead','weekly_digest') THEN RETURN false;END IF;
 UPDATE public.notification_preferences SET enabled=CASE WHEN channel='lead' THEN false ELSE enabled END,digest_enabled=CASE WHEN channel='weekly_digest' THEN false ELSE digest_enabled END,next_digest_at=CASE WHEN channel='weekly_digest' THEN NULL ELSE next_digest_at END,token_version=token_version+1,updated_at=now() WHERE id=target AND token_version=version;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed>0 THEN UPDATE public.notification_outbox SET status='cancelled' WHERE preference_id=target AND kind=channel AND status IN('pending','retry','queued');RETURN true;END IF;
 RETURN EXISTS(SELECT 1 FROM public.notification_preferences WHERE id=target AND CASE WHEN channel='lead' THEN NOT enabled ELSE NOT digest_enabled END);
END $$;
CREATE OR REPLACE FUNCTION buildkit_delivery.unsubscribe(target uuid,version integer) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$SELECT buildkit_private.unsubscribe_channel(target,version,'lead')$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA buildkit_delivery FROM PUBLIC;
REVOKE ALL ON FUNCTION buildkit_private.unsubscribe_channel(uuid,integer,text) FROM PUBLIC;
