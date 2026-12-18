CREATE OR REPLACE FUNCTION buildkit_delivery.claim_digest(batch_size integer) RETURNS TABLE(id uuid,lease_token uuid,attempts integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 BEGIN
 UPDATE public.notification_outbox o SET status='failed',lease_expires_at=NULL WHERE o.status='queued' AND o.attempts>=5 AND o.lease_expires_at<now();
 RETURN QUERY WITH due AS(SELECT o.id FROM public.notification_outbox o WHERE o.kind='weekly_digest' AND o.attempts<5 AND((o.status IN('pending','retry') AND o.next_attempt_at<=now()) OR(o.status='queued' AND o.lease_expires_at<now())) ORDER BY o.created_at,o.id FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(batch_size,20))) UPDATE public.notification_outbox o SET status='queued',attempts=o.attempts+1,lease_token=gen_random_uuid(),lease_expires_at=now()+interval '2 minutes' FROM due WHERE o.id=due.id RETURNING o.id,o.lease_token,o.attempts;
 END $$;
CREATE OR REPLACE FUNCTION buildkit_delivery.claim_invitation(batch_size integer) RETURNS TABLE(id uuid,lease_token uuid,attempts integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 BEGIN
 UPDATE public.team_invitations o SET delivery_status='failed',lease_expires_at=NULL WHERE o.delivery_status='queued' AND o.attempts>=5 AND o.lease_expires_at<now();
 RETURN QUERY WITH due AS(SELECT o.id FROM public.team_invitations o WHERE o.status='pending' AND o.expires_at>now() AND o.attempts<5 AND((o.delivery_status IN('pending','retry') AND o.next_attempt_at<=now()) OR(o.delivery_status='queued' AND o.lease_expires_at<now())) ORDER BY o.created_at,o.id FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(batch_size,20))) UPDATE public.team_invitations o SET delivery_status='queued',attempts=o.attempts+1,lease_token=gen_random_uuid(),lease_expires_at=now()+interval '2 minutes' FROM due WHERE o.id=due.id RETURNING o.id,o.lease_token,o.attempts;
 END $$;
CREATE OR REPLACE FUNCTION buildkit_delivery.claim_webhook(batch_size integer) RETURNS TABLE(id uuid,lease_token uuid,attempts integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 BEGIN
 UPDATE public.webhook_deliveries o SET status='failed',lease_expires_at=NULL WHERE o.status='queued' AND o.attempts>=5 AND o.lease_expires_at<now();
 RETURN QUERY WITH due AS(SELECT o.id FROM public.webhook_deliveries o WHERE true AND o.attempts<5 AND((o.status IN('pending','retry') AND o.next_attempt_at<=now()) OR(o.status='queued' AND o.lease_expires_at<now())) ORDER BY o.created_at,o.id FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(batch_size,20))) UPDATE public.webhook_deliveries o SET status='queued',attempts=o.attempts+1,lease_token=gen_random_uuid(),lease_expires_at=now()+interval '2 minutes' FROM due WHERE o.id=due.id RETURNING o.id,o.lease_token,o.attempts;
 END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA buildkit_delivery FROM PUBLIC;
