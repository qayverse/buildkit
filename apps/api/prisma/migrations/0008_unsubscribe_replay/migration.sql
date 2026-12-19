CREATE OR REPLACE FUNCTION buildkit_delivery.unsubscribe(target uuid,version integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE changed integer;
BEGIN
 UPDATE public.notification_preferences SET enabled=false,token_version=token_version+1,updated_at=now() WHERE id=target AND token_version=version;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed>0 THEN
  UPDATE public.notification_outbox SET status='cancelled' WHERE preference_id=target AND status IN('pending','retry','queued');
  RETURN true;
 END IF;
 -- A replay after successful opt-out is safe. A stale token cannot undo a
 -- later explicit opt-in, and must not claim that preference was disabled.
 RETURN EXISTS(SELECT 1 FROM public.notification_preferences WHERE id=target AND NOT enabled);
END $$;
