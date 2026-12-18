CREATE TABLE billing_plans(id "PlanTier" PRIMARY KEY,name text NOT NULL,description text NOT NULL,currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),monthly integer NOT NULL CHECK(monthly>=0),yearly integer NOT NULL CHECK(yearly>=0),features jsonb NOT NULL,limits jsonb NOT NULL,fixture boolean NOT NULL DEFAULT false);
CREATE TABLE billing_subscriptions(id uuid PRIMARY KEY,workspace_id uuid UNIQUE NOT NULL REFERENCES workspaces(id),provider text NOT NULL,customer_ref text,subscription_ref text UNIQUE,plan_id "PlanTier" NOT NULL DEFAULT 'free',interval text NOT NULL DEFAULT 'monthly' CHECK(interval IN('monthly','yearly')),status text NOT NULL DEFAULT 'free' CHECK(status IN('free','active','past_due','unpaid','canceled')),current_period_start timestamptz,current_period_end timestamptz,cancel_at_period_end boolean NOT NULL DEFAULT false,pending_plan_id "PlanTier",grace_ends_at timestamptz,provider_version integer NOT NULL DEFAULT 0,revision integer NOT NULL DEFAULT 1,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE billing_operations(id uuid PRIMARY KEY,workspace_id uuid NOT NULL REFERENCES workspaces(id),user_id uuid NOT NULL,idempotency_key uuid NOT NULL,request_hash text NOT NULL,action text NOT NULL,payload jsonb NOT NULL,status text NOT NULL DEFAULT 'created',expires_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(workspace_id,idempotency_key));
CREATE INDEX billing_operations_workspace_id_created_at_idx ON billing_operations(workspace_id,created_at);
CREATE TABLE billing_invoices(id uuid PRIMARY KEY,workspace_id uuid NOT NULL REFERENCES workspaces(id),provider_ref text UNIQUE NOT NULL,amount integer NOT NULL CHECK(amount>=0),currency text NOT NULL,status text NOT NULL CHECK(status IN('paid','open','void')),plan_id "PlanTier" NOT NULL,interval text NOT NULL,issued_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX billing_invoices_workspace_id_issued_at_id_idx ON billing_invoices(workspace_id,issued_at,id);
-- Minimal receipts survive tenant deletion; they contain no card or invoice payloads.
CREATE TABLE billing_webhook_receipts(id uuid PRIMARY KEY,workspace_id uuid,provider text NOT NULL,event_ref text NOT NULL,payload_hash text NOT NULL,status text NOT NULL,processed_at timestamptz NOT NULL DEFAULT now(),UNIQUE(provider,event_ref));
CREATE TABLE billing_usage(id uuid PRIMARY KEY,workspace_id uuid NOT NULL REFERENCES workspaces(id),period_start date NOT NULL,metric text NOT NULL,quantity integer NOT NULL DEFAULT 0 CHECK(quantity>=0),UNIQUE(workspace_id,period_start,metric));
CREATE TABLE local_billing_states(id uuid PRIMARY KEY,workspace_id uuid UNIQUE NOT NULL REFERENCES workspaces(id),reference text UNIQUE NOT NULL,snapshot jsonb NOT NULL,updated_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE billing_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY catalogue_read ON billing_plans FOR SELECT USING(buildkit_private.user_id() IS NOT NULL);
DO $$DECLARE tab text;BEGIN
 FOREACH tab IN ARRAY ARRAY['billing_subscriptions','billing_operations','billing_invoices','local_billing_states'] LOOP
 EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',tab);
 EXECUTE format('CREATE POLICY billing_owner ON %I FOR ALL USING(buildkit_private.member_role(workspace_id)=''owner'') WITH CHECK(buildkit_private.member_role(workspace_id)=''owner'')',tab);
 END LOOP;
END $$;
ALTER TABLE billing_operations FORCE ROW LEVEL SECURITY;
ALTER TABLE billing_invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE billing_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY usage_read ON billing_usage FOR SELECT USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY usage_delete ON billing_usage FOR DELETE USING(buildkit_private.member_role(workspace_id)='owner');
ALTER TABLE billing_webhook_receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY receipt_read ON billing_webhook_receipts FOR SELECT USING(buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY receipt_create ON billing_webhook_receipts FOR INSERT WITH CHECK(workspace_id IS NULL OR buildkit_private.member_role(workspace_id)='owner');
CREATE FUNCTION buildkit_private.billing_effective_plan(target uuid) RETURNS "PlanTier" LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT coalesce((SELECT s.plan_id FROM public.billing_subscriptions s WHERE s.workspace_id=target AND s.provider_version>0 AND s.current_period_end>now() AND(s.status='active' OR(s.status='past_due' AND s.grace_ends_at>now()))),'free'::public."PlanTier")
$$;
CREATE FUNCTION buildkit_private.billing_limits(target uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE answer jsonb;BEGIN SELECT p.limits INTO answer FROM public.billing_plans p WHERE p.id=buildkit_private.billing_effective_plan(target);IF answer IS NULL THEN RAISE EXCEPTION 'Billing plan configuration required' USING ERRCODE='BK503';END IF;RETURN answer;END $$;
CREATE FUNCTION buildkit_private.billing_context(provider_name text,external_ref text) RETURNS TABLE("workspaceId" uuid,"userId" uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT s.workspace_id,m.user_id FROM public.billing_subscriptions s JOIN public.workspaces w ON w.id=s.workspace_id JOIN public.memberships m ON m.workspace_id=s.workspace_id JOIN public.users u ON u.id=m.user_id WHERE s.provider=provider_name AND s.subscription_ref=external_ref AND w.status='active' AND m.role='owner' AND m.status='active' AND u.disabled_at IS NULL ORDER BY m.created_at,m.id LIMIT 1
$$;
CREATE FUNCTION buildkit_private.billing_receipt(provider_name text,event_name text) RETURNS TABLE("payloadHash" text,status text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$SELECT payload_hash,status FROM public.billing_webhook_receipts WHERE provider=provider_name AND event_ref=event_name$$;
CREATE FUNCTION buildkit_private.billing_quota() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE quota jsonb; used bigint; maximum integer; target uuid:=NEW.workspace_id; period date:=(date_trunc('month',now() AT TIME ZONE 'UTC'))::date; metric_name text; delta integer:=1;
BEGIN
 -- Serialize all allocation paths, including onboarding, copying and public submissions.
 PERFORM 1 FROM public.workspaces WHERE id=target FOR UPDATE;
 quota:=buildkit_private.billing_limits(target);
 IF current_setting('app.billing_allow_fixtures',true)='false' AND EXISTS(SELECT 1 FROM public.billing_plans WHERE id=buildkit_private.billing_effective_plan(target) AND fixture) THEN RAISE EXCEPTION 'Commercial configuration required' USING ERRCODE='BK503';END IF;
 IF TG_TABLE_NAME='widgets' THEN
  IF TG_OP='INSERT' OR(NEW.deleted_at IS NULL AND NEW.status<>'archived' AND(OLD.deleted_at IS NOT NULL OR OLD.status='archived')) THEN
   IF NEW.deleted_at IS NULL AND NEW.status<>'archived' THEN
    SELECT count(*) INTO used FROM public.widgets WHERE workspace_id=target AND deleted_at IS NULL AND status<>'archived' AND id<>NEW.id;
    maximum:=(quota->>'widgets')::integer;IF maximum IS NOT NULL AND used>=maximum THEN RAISE EXCEPTION 'Saved tool limit reached' USING ERRCODE='BK402';END IF;
   END IF;
  END IF;
  IF NEW.status='published' AND(TG_OP='INSERT' OR OLD.status<>'published') THEN
   SELECT count(*) INTO used FROM public.widgets WHERE workspace_id=target AND status='published' AND deleted_at IS NULL AND id<>NEW.id;
   maximum:=(quota->>'published')::integer;IF maximum IS NOT NULL AND used>=maximum THEN RAISE EXCEPTION 'Published tool limit reached' USING ERRCODE='BK402';END IF;
  END IF;
 ELSIF TG_TABLE_NAME IN('team_invitations','memberships') THEN
  IF TG_TABLE_NAME='team_invitations' AND NEW.status<>'pending' THEN RETURN NEW;END IF;
  IF TG_TABLE_NAME='memberships' AND NEW.status<>'active' THEN RETURN NEW;END IF;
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
  IF NEW.status<>'reserved' THEN RETURN NEW;END IF;
  maximum:=(quota->>'aiCredits')::integer;
  -- AI usage has FORCE RLS; evaluate under the already authenticated authoring identity.
  SELECT coalesce(sum(a.credits_used),0) INTO used FROM public.ai_usage_events a WHERE a.workspace_id=target AND a.id<>NEW.id AND((a.status='succeeded' AND a.created_at>=period) OR(a.status='reserved' AND a.created_at>now()-interval '2 minutes'));
  IF maximum IS NOT NULL AND used+NEW.credits_used>maximum THEN RAISE EXCEPTION 'Monthly AI credit limit reached' USING ERRCODE='BK402';END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER quota_widgets BEFORE INSERT OR UPDATE OF status,deleted_at ON widgets FOR EACH ROW EXECUTE FUNCTION buildkit_private.billing_quota();
CREATE TRIGGER quota_invites BEFORE INSERT OR UPDATE OF status,expires_at ON team_invitations FOR EACH ROW EXECUTE FUNCTION buildkit_private.billing_quota();
CREATE TRIGGER quota_members BEFORE INSERT OR UPDATE OF status ON memberships FOR EACH ROW EXECUTE FUNCTION buildkit_private.billing_quota();
CREATE TRIGGER quota_leads BEFORE INSERT ON leads FOR EACH ROW EXECUTE FUNCTION buildkit_private.billing_quota();
CREATE TRIGGER quota_ai BEFORE INSERT ON ai_usage_events FOR EACH ROW EXECUTE FUNCTION buildkit_private.billing_quota();
CREATE INDEX billing_subscription_status_period ON billing_subscriptions(status,current_period_end);
CREATE INDEX billing_receipts_workspace_processed ON billing_webhook_receipts(workspace_id,processed_at);
REVOKE ALL ON FUNCTION buildkit_private.billing_effective_plan(uuid),buildkit_private.billing_limits(uuid),buildkit_private.billing_context(text,text),buildkit_private.billing_receipt(text,text),buildkit_private.billing_quota() FROM PUBLIC;

CREATE FUNCTION buildkit_private.entitlements(target uuid) RETURNS TABLE("planId" text,limits jsonb,fixture boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT p.id::text,p.limits,p.fixture FROM public.billing_plans p WHERE p.id=buildkit_private.billing_effective_plan(target) AND(buildkit_private.member_role(target) IS NOT NULL OR EXISTS(SELECT 1 FROM public.widgets w JOIN public.workspaces s ON s.id=w.workspace_id WHERE w.workspace_id=target AND w.slug=current_setting('app.public_slug',true) AND w.status='published' AND w.deleted_at IS NULL AND s.status='active'))
$$;
REVOKE ALL ON FUNCTION buildkit_private.entitlements(uuid) FROM PUBLIC;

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
  IF EXISTS(SELECT 1 FROM public.billing_subscriptions WHERE workspace_id=w.id AND provider_version>0 AND plan_id<>'free' AND status IN('active','past_due') AND current_period_end>now() AND NOT cancel_at_period_end) THEN RAISE EXCEPTION 'Cancel the paid subscription before deleting this workspace' USING ERRCODE='BK409';END IF;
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

CREATE OR REPLACE FUNCTION buildkit_delivery.finish_deletion(job_id uuid,lease uuid,succeeded boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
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
  DELETE FROM public.billing_operations WHERE workspace_id=d.workspace_id;
  DELETE FROM public.billing_invoices WHERE workspace_id=d.workspace_id;
  DELETE FROM public.billing_usage WHERE workspace_id=d.workspace_id;
  DELETE FROM public.local_billing_states WHERE workspace_id=d.workspace_id;
  DELETE FROM public.billing_subscriptions WHERE workspace_id=d.workspace_id;
  UPDATE public.billing_webhook_receipts SET workspace_id=NULL WHERE workspace_id=d.workspace_id;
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

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA buildkit_delivery FROM PUBLIC;
