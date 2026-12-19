CREATE SCHEMA buildkit_delivery;
REVOKE ALL ON SCHEMA buildkit_delivery FROM PUBLIC;
-- Existing FORCE RLS on leads is preserved. Delivery uses the consenting
-- recipient's validated membership context inside a restricted capability.
CREATE FUNCTION buildkit_delivery.queue_lead() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 INSERT INTO public.notification_outbox(id,workspace_id,lead_id,preference_id)
 SELECT gen_random_uuid(),NEW.workspace_id,NEW.id,p.id FROM public.notification_preferences p
 JOIN public.memberships m ON m.workspace_id=p.workspace_id AND m.user_id=p.user_id AND m.status='active'
 WHERE p.workspace_id=NEW.workspace_id AND p.enabled AND m.role IN('owner','admin','editor') ON CONFLICT(lead_id,preference_id) DO NOTHING;
 RETURN NEW;
END $$;
CREATE TRIGGER lead_notification AFTER INSERT ON leads FOR EACH ROW EXECUTE FUNCTION buildkit_delivery.queue_lead();
CREATE FUNCTION buildkit_delivery.claim(batch_size integer) RETURNS TABLE(id uuid,lease_token uuid,attempts integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.notification_outbox o SET status='cancelled' WHERE status IN('pending','retry','queued') AND NOT EXISTS(
 SELECT 1 FROM public.notification_preferences p JOIN public.workspaces w ON w.id=p.workspace_id JOIN public.memberships m ON m.workspace_id=p.workspace_id AND m.user_id=p.user_id JOIN public.users u ON u.id=p.user_id
 WHERE p.id=o.preference_id AND p.workspace_id=o.workspace_id AND p.enabled AND w.status='active' AND m.status='active' AND m.role IN('owner','admin','editor') AND u.disabled_at IS NULL);
 RETURN QUERY WITH due AS(SELECT o.id FROM public.notification_outbox o WHERE o.attempts<5 AND ((o.status IN('pending','retry') AND o.next_attempt_at<=now()) OR(o.status='queued' AND o.lease_expires_at<now())) ORDER BY o.created_at,o.id FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(batch_size,20)))
 UPDATE public.notification_outbox o SET status='queued',attempts=o.attempts+1,lease_token=gen_random_uuid(),lease_expires_at=now()+interval '2 minutes' FROM due WHERE o.id=due.id RETURNING o.id,o.lease_token,o.attempts;
END $$;
CREATE FUNCTION buildkit_delivery.payload(job_id uuid,lease uuid) RETURNS TABLE(id uuid,workspace_id uuid,email text,preference_id uuid,token_version integer,receipt_code text,total double precision,currency text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE recipient record; old_user text:=coalesce(current_setting('app.user_id',true),'');old_workspace text:=coalesce(current_setting('app.workspace_id',true),'');
BEGIN
 SELECT o.id,o.workspace_id,o.lead_id,p.id AS preference_id,p.user_id,p.email,p.token_version INTO recipient FROM public.notification_outbox o JOIN public.notification_preferences p ON p.id=o.preference_id AND p.workspace_id=o.workspace_id JOIN public.workspaces w ON w.id=o.workspace_id JOIN public.memberships m ON m.workspace_id=p.workspace_id AND m.user_id=p.user_id JOIN public.users u ON u.id=p.user_id
 WHERE o.id=job_id AND o.lease_token=lease AND o.status='queued' AND o.lease_expires_at>now() AND p.enabled AND w.status='active' AND m.status='active' AND m.role IN('owner','admin','editor') AND u.disabled_at IS NULL;
 IF NOT FOUND THEN RETURN;END IF;
 PERFORM set_config('app.user_id',recipient.user_id::text,true),set_config('app.workspace_id',recipient.workspace_id::text,true);
 RETURN QUERY SELECT recipient.id,recipient.workspace_id,recipient.email,recipient.preference_id,recipient.token_version,l.receipt_code,l.quote_total,l.currency FROM public.leads l WHERE l.id=recipient.lead_id AND l.workspace_id=recipient.workspace_id AND l.anonymized_at IS NULL;
 PERFORM set_config('app.user_id',old_user,true),set_config('app.workspace_id',old_workspace,true);
EXCEPTION WHEN OTHERS THEN
 PERFORM set_config('app.user_id',old_user,true),set_config('app.workspace_id',old_workspace,true);RAISE;
END $$;
CREATE FUNCTION buildkit_delivery.finish(job_id uuid,lease uuid,succeeded boolean) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 UPDATE public.notification_outbox SET status=CASE WHEN succeeded THEN 'delivered' WHEN attempts>=5 THEN 'failed' ELSE 'retry' END,delivered_at=CASE WHEN succeeded THEN now() ELSE NULL END,error_code=CASE WHEN succeeded THEN NULL ELSE 'DELIVERY_FAILED' END,next_attempt_at=now()+make_interval(secs=>least(3600,power(2,attempts)::integer*5)),lease_expires_at=NULL WHERE id=job_id AND lease_token=lease AND status='queued'
$$;
CREATE FUNCTION buildkit_delivery.unsubscribe(target uuid,version integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE changed integer;
BEGIN
 UPDATE public.notification_preferences SET enabled=false,token_version=token_version+1,updated_at=now() WHERE id=target AND token_version=version;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed>0 THEN UPDATE public.notification_outbox SET status='cancelled' WHERE preference_id=target AND status IN('pending','retry','queued');END IF;
 RETURN changed>0;
END $$;
CREATE FUNCTION buildkit_private.unsubscribe_notification(target uuid,version integer) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$SELECT buildkit_delivery.unsubscribe(target,version)$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA buildkit_delivery FROM PUBLIC;
REVOKE ALL ON FUNCTION buildkit_private.unsubscribe_notification(uuid,integer) FROM PUBLIC;
