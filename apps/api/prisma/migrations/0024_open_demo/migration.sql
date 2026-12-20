-- Global, read-only status. Only the database owner can replace this function.
CREATE FUNCTION buildkit_private.demo_mode() RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;

CREATE OR REPLACE FUNCTION buildkit_private.billing_quota() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE quota jsonb; used bigint; maximum integer; target uuid:=NEW.workspace_id; period date:=(date_trunc('month',now() AT TIME ZONE 'UTC'))::date; metric_name text; delta integer:=1;
BEGIN
 -- Serialize all allocation paths, including onboarding, copying and public submissions.
 PERFORM 1 FROM public.workspaces WHERE id=target FOR UPDATE;
 -- Preserve monthly inquiry counters during the demo.
 IF buildkit_private.demo_mode() THEN
  IF TG_TABLE_NAME <> 'leads' THEN RETURN NEW; END IF;
  quota := '{}'::jsonb;
 ELSE
  quota:=buildkit_private.billing_limits(target);
 IF current_setting('app.billing_allow_fixtures',true)='false' AND EXISTS(SELECT 1 FROM public.billing_plans WHERE id=buildkit_private.billing_effective_plan(target) AND fixture) THEN RAISE EXCEPTION 'Commercial configuration required' USING ERRCODE='BK503';END IF;
 END IF;
 IF TG_TABLE_NAME='widgets' THEN
  IF TG_OP='INSERT' OR(NEW.deleted_at IS NULL AND NEW.status::text<>'archived' AND(OLD.deleted_at IS NOT NULL OR OLD.status::text='archived')) THEN
   IF NEW.deleted_at IS NULL AND NEW.status::text<>'archived' THEN
    SELECT count(*) INTO used FROM public.widgets WHERE workspace_id=target AND deleted_at IS NULL AND status<>'archived' AND id<>NEW.id;
    maximum:=(quota->>'widgets')::integer;IF maximum IS NOT NULL AND used>=maximum THEN RAISE EXCEPTION 'Saved tool limit reached' USING ERRCODE='BK402';END IF;
   END IF;
  END IF;
  IF NEW.status::text='published' AND(TG_OP='INSERT' OR OLD.status::text<>'published') THEN
   SELECT count(*) INTO used FROM public.widgets WHERE workspace_id=target AND status='published' AND deleted_at IS NULL AND id<>NEW.id;
   maximum:=(quota->>'published')::integer;IF maximum IS NOT NULL AND used>=maximum THEN RAISE EXCEPTION 'Published tool limit reached' USING ERRCODE='BK402';END IF;
  END IF;
 ELSIF TG_TABLE_NAME IN('team_invitations','memberships') THEN
  IF TG_TABLE_NAME='team_invitations' AND NEW.status::text<>'pending' THEN RETURN NEW;END IF;
  IF TG_TABLE_NAME='memberships' AND NEW.status::text<>'active' THEN RETURN NEW;END IF;
  SELECT count(*) INTO used FROM public.memberships m WHERE m.workspace_id=target AND m.status='active' AND (TG_TABLE_NAME<>'memberships' OR m.id<>NEW.id);
  IF TG_TABLE_NAME='memberships' THEN
   SELECT used+count(*) INTO used FROM public.team_invitations i WHERE i.workspace_id=target AND i.status='pending' AND i.expires_at>now() AND lower(i.email)<>coalesce((SELECT lower(u.email) FROM public.users u WHERE u.id=NEW.user_id),'');
  ELSE
   SELECT used+count(*) INTO used FROM public.team_invitations i WHERE i.workspace_id=target AND i.status='pending' AND i.expires_at>now() AND i.id<>NEW.id;
  END IF;
  maximum:=(quota->>'seats')::integer;IF maximum IS NOT NULL AND used>=maximum THEN RAISE EXCEPTION 'Team seat limit reached' USING ERRCODE='BK402';END IF;
 ELSIF TG_TABLE_NAME='leads' THEN
  maximum:=(quota->>'leads')::integer;
  INSERT INTO public.billing_usage(id,workspace_id,period_start,metric,quantity) VALUES(gen_random_uuid(),target,period,'leads',1)
  ON CONFLICT(workspace_id,period_start,metric) DO UPDATE SET quantity=billing_usage.quantity+1 RETURNING quantity INTO used;
  IF maximum IS NOT NULL AND used>maximum THEN RAISE EXCEPTION 'Monthly inquiry limit reached' USING ERRCODE='BK402';END IF;
 ELSIF TG_TABLE_NAME='ai_usage_events' THEN
  IF NEW.status::text<>'reserved' THEN RETURN NEW;END IF;
  maximum:=(quota->>'aiCredits')::integer;
  -- AI usage has FORCE RLS; evaluate under the already authenticated authoring identity.
  SELECT coalesce(sum(a.credits_used),0) INTO used FROM public.ai_usage_events a WHERE a.workspace_id=target AND a.id<>NEW.id AND((a.status='succeeded' AND a.created_at>=(period::timestamp AT TIME ZONE 'UTC')) OR(a.status='reserved' AND a.created_at>now()-interval '2 minutes'));
  IF maximum IS NOT NULL AND used+NEW.credits_used>maximum THEN RAISE EXCEPTION 'Monthly AI credit limit reached' USING ERRCODE='BK402';END IF;
 END IF;
 RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION buildkit_private.billing_quota() FROM PUBLIC;
