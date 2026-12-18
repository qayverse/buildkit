CREATE TABLE buildkit_private.platform_admins (
 user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE RESTRICT,
 role text NOT NULL CHECK(role IN ('support','operator')), disabled_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE buildkit_private.support_grants (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES buildkit_private.platform_admins(user_id),
 workspace_ids uuid[] NOT NULL CHECK(cardinality(workspace_ids)<=50), reason text NOT NULL CHECK(length(reason) BETWEEN 5 AND 1000),
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 revoked_at timestamptz, CHECK(expires_at>created_at AND expires_at<=created_at+interval '24 hours')
);
CREATE INDEX support_grants_user_expiry ON buildkit_private.support_grants(user_id,expires_at);
CREATE TABLE buildkit_private.admin_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid NOT NULL, grant_id uuid,
 action text NOT NULL, target text, reason text NOT NULL, at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_scope_at ON buildkit_private.admin_audit(grant_id,at DESC,id);
CREATE TABLE buildkit_private.admin_operations (
 actor_id uuid NOT NULL, operation_id uuid NOT NULL, fingerprint text NOT NULL,
 result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(actor_id,operation_id)
);
CREATE TABLE public.system_template_publications (
 id text PRIMARY KEY, enabled boolean NOT NULL DEFAULT true, revision integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.system_template_publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_template_publications FORCE ROW LEVEL SECURITY;
CREATE POLICY template_publication_read ON public.system_template_publications FOR SELECT USING (buildkit_private.user_id() IS NOT NULL);
-- Private control tables are callable only through narrow owner functions, not direct runtime access.
REVOKE ALL ON ALL TABLES IN SCHEMA buildkit_private FROM PUBLIC;
ALTER TABLE public.ai_usage_events ADD COLUMN input_tokens integer CHECK(input_tokens>=0), ADD COLUMN output_tokens integer CHECK(output_tokens>=0), ADD COLUMN estimated_cost_micros bigint CHECK(estimated_cost_micros>=0);
CREATE FUNCTION buildkit_private.admin_scope() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('id',g.id,'role',a.role,'workspaces',g.workspace_ids,'reason',g.reason,'expiresAt',g.expires_at)
 FROM buildkit_private.support_grants g JOIN buildkit_private.platform_admins a ON a.user_id=g.user_id JOIN public.users u ON u.id=a.user_id
 WHERE g.user_id=buildkit_private.user_id() AND a.disabled_at IS NULL AND u.disabled_at IS NULL
 AND current_setting('app.platform_mfa',true)='true' AND g.revoked_at IS NULL AND g.expires_at>clock_timestamp()
 AND (nullif(current_setting('app.platform_scope',true),'') IS NULL OR g.id::text=current_setting('app.platform_scope',true))
 ORDER BY g.created_at DESC,g.id LIMIT 1
$$;
CREATE FUNCTION buildkit_private.admin_workspace(target uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT EXISTS(SELECT 1 FROM jsonb_array_elements_text(buildkit_private.admin_scope()->'workspaces') w WHERE w.value=target::text)
$$;
CREATE POLICY platform_usage_inspection ON public.ai_usage_events FOR SELECT USING (buildkit_private.admin_workspace(workspace_id));
CREATE POLICY platform_subscription_inspection ON public.billing_subscriptions FOR SELECT USING (buildkit_private.admin_workspace(workspace_id));
CREATE POLICY platform_notification_inspection ON public.notification_outbox FOR SELECT USING (buildkit_private.admin_workspace(workspace_id));
CREATE POLICY platform_webhook_inspection ON public.webhook_deliveries FOR SELECT USING (buildkit_private.admin_workspace(workspace_id));
CREATE POLICY platform_template_update ON public.system_template_publications FOR ALL
 USING (buildkit_private.admin_scope()->>'role'='operator') WITH CHECK(buildkit_private.admin_scope()->>'role'='operator');
CREATE FUNCTION buildkit_private.admin_view() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE scope jsonb; ids uuid[]; answer jsonb; BEGIN
 scope:=buildkit_private.admin_scope();
 IF scope IS NULL THEN
   INSERT INTO buildkit_private.admin_audit(actor_id,action,reason) VALUES(buildkit_private.user_id(),'access.denied','Platform role, MFA or support grant missing');
   RETURN jsonb_build_object('error','ADMIN_ACCESS_REQUIRED');
 END IF;
 SELECT coalesce(array_agg(value::uuid),'{}') INTO ids FROM jsonb_array_elements_text(scope->'workspaces');
 INSERT INTO buildkit_private.admin_audit(actor_id,grant_id,action,reason) VALUES(buildkit_private.user_id(),(scope->>'id')::uuid,'scope.inspected',scope->>'reason');
 SELECT jsonb_build_object('authorized',true,'mfa',true,'scope',scope->>'id','role',scope->>'role','scopeReason',scope->>'reason','expiresAt',scope->>'expiresAt','revision',clock_timestamp()::text,
 'workspaces',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'status',CASE WHEN status='active' THEN 'active' ELSE 'suspended' END,'detail','Workspace '||slug||' � '||status::text,'updatedAt',updated_at,'revision',md5(updated_at::text||status::text))) FROM public.workspaces WHERE id=ANY(ids)),'[]'::jsonb),
 'users',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',coalesce(display_name,email,id::text),'status',CASE WHEN disabled_at IS NULL THEN 'active' ELSE 'suspended' END,'detail',coalesce(email,'No email recorded'),'updatedAt',updated_at,'revision',md5(updated_at::text||coalesce(disabled_at::text,'')))) FROM (SELECT * FROM public.users WHERE id IN(SELECT user_id FROM public.memberships WHERE workspace_id=ANY(ids)) ORDER BY id LIMIT 200) bounded_users),'[]'::jsonb),
 'subscriptions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',workspace_id,'name',plan_id::text,'status',CASE WHEN status='active' THEN 'active' ELSE 'inactive' END,'detail','Read-only � '||provider||' � '||status,'updatedAt',updated_at,'revision',revision::text)) FROM public.billing_subscriptions WHERE workspace_id=ANY(ids)),'[]'::jsonb),
 'templates',CASE WHEN scope->>'role'='operator' THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',id,'status',CASE WHEN enabled THEN 'active' ELSE 'inactive' END,'detail','Versioned system template; existing tools preserved','updatedAt',updated_at,'revision',revision::text)) FROM public.system_template_publications),'[]'::jsonb) ELSE '[]'::jsonb END,
 'services','[]'::jsonb,'metrics','[]'::jsonb,
 'audit',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'actor',actor_id,'action',action||coalesce(' � '||target,'')||' � '||reason,'scope',grant_id,'at',at) ORDER BY at DESC,id) FROM (SELECT * FROM buildkit_private.admin_audit WHERE grant_id=(scope->>'id')::uuid ORDER BY at DESC,id LIMIT 100) x),'[]'::jsonb),
 'usage',(SELECT jsonb_build_object('requests',count(*),'failures',count(*) FILTER(WHERE status='failed'),'inputTokens',sum(input_tokens),'outputTokens',sum(output_tokens),'estimatedCostMicros',sum(estimated_cost_micros),'unmetered',count(*) FILTER(WHERE status='succeeded' AND (input_tokens IS NULL OR output_tokens IS NULL OR estimated_cost_micros IS NULL))) FROM public.ai_usage_events WHERE workspace_id=ANY(ids) AND created_at>=now()-interval '30 days'),
 'delivery',(SELECT jsonb_build_object('pending',count(*) FILTER(WHERE status IN ('pending','sending')),'failed',count(*) FILTER(WHERE status='failed')) FROM public.notification_outbox WHERE workspace_id=ANY(ids)),
 'deliveryFailures',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name','Notification '||id,'status','degraded','detail','Delivery failed; inspect provider configuration. Payload withheld.','updatedAt',created_at,'revision',id::text)) FROM (SELECT id,created_at FROM public.notification_outbox WHERE workspace_id=ANY(ids) AND status='failed' ORDER BY created_at DESC LIMIT 20) d),'[]'::jsonb)
 ) INTO answer; RETURN answer;
END $$;
CREATE FUNCTION buildkit_private.admin_action(command jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE scope jsonb; target_id uuid; expected text; actual text; target_status text; enabled_now boolean; prior record; result jsonb; fingerprint text; BEGIN
 scope:=buildkit_private.admin_scope();
 IF scope IS NULL THEN RETURN jsonb_build_object('error','ADMIN_ACCESS_REQUIRED'); END IF;
 IF command->>'scope'<>scope->>'id' OR length(coalesce(command->>'reason','')) NOT BETWEEN 5 AND 1000 THEN RETURN jsonb_build_object('error','INVALID_ADMIN_ACTION'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin:'||buildkit_private.user_id()::text,0));
 fingerprint:=md5(command::text);
 SELECT * INTO prior FROM buildkit_private.admin_operations WHERE actor_id=buildkit_private.user_id() AND operation_id=(command->>'operationId')::uuid;
 IF FOUND THEN
  IF prior.fingerprint<>fingerprint THEN RETURN jsonb_build_object('error','IDEMPOTENCY_CONFLICT'); END IF;
  RETURN prior.result;
 END IF;
 expected:=command->>'revision';
 IF command->>'collection' IN ('users','workspaces') AND command->>'action' IN ('suspend','restore') THEN
  target_id:=(command->>'id')::uuid;
  IF command->>'collection'='workspaces' THEN
   IF NOT buildkit_private.admin_workspace(target_id) THEN RETURN jsonb_build_object('error','ADMIN_TARGET_DENIED'); END IF;
   SELECT md5(updated_at::text||status::text),status::text INTO actual,target_status FROM public.workspaces WHERE id=target_id FOR UPDATE;
   IF target_status='deleting' THEN RETURN jsonb_build_object('error','RECORD_CONFLICT'); END IF;
   IF actual IS NULL OR expected<>actual THEN RETURN jsonb_build_object('error','RECORD_CONFLICT'); END IF;
   UPDATE public.workspaces SET status=CASE WHEN command->>'action'='suspend' THEN 'suspended'::public."WorkspaceStatus" ELSE 'active'::public."WorkspaceStatus" END,updated_at=clock_timestamp() WHERE id=target_id;
  ELSE
   IF target_id=buildkit_private.user_id() OR EXISTS(SELECT 1 FROM buildkit_private.platform_admins WHERE user_id=target_id) OR NOT EXISTS(SELECT 1 FROM public.memberships WHERE user_id=target_id AND buildkit_private.admin_workspace(workspace_id)) OR EXISTS(SELECT 1 FROM public.memberships WHERE user_id=target_id AND NOT buildkit_private.admin_workspace(workspace_id)) THEN RETURN jsonb_build_object('error','ADMIN_TARGET_DENIED'); END IF;
   SELECT md5(updated_at::text||coalesce(disabled_at::text,'')) INTO actual FROM public.users WHERE id=target_id FOR UPDATE;
   IF actual IS NULL OR actual<>expected THEN RETURN jsonb_build_object('error','RECORD_CONFLICT'); END IF;
   UPDATE public.users SET disabled_at=CASE WHEN command->>'action'='suspend' THEN clock_timestamp() ELSE NULL END,updated_at=clock_timestamp() WHERE id=target_id;
  END IF;
 ELSIF command->>'collection'='templates' AND command->>'action' IN ('activate-template','retire-template') AND scope->>'role'='operator' THEN
  SELECT revision::text,enabled INTO actual,enabled_now FROM public.system_template_publications WHERE id=command->>'id' FOR UPDATE;
  IF actual IS NULL OR actual<>expected THEN RETURN jsonb_build_object('error','RECORD_CONFLICT'); END IF;
  UPDATE public.system_template_publications SET enabled=(command->>'action'='activate-template'),revision=revision+1,updated_at=clock_timestamp() WHERE id=command->>'id';
 ELSIF command->>'collection'='services' AND command->>'action'='refresh-health' AND scope->>'role'='operator' THEN
  NULL;
 ELSE RETURN jsonb_build_object('error','ADMIN_TARGET_DENIED'); END IF;
 INSERT INTO buildkit_private.admin_audit(actor_id,grant_id,action,target,reason) VALUES(buildkit_private.user_id(),(scope->>'id')::uuid,command->>'action',command->>'id',command->>'reason');
 result:=jsonb_build_object('ok',true);
 INSERT INTO buildkit_private.admin_operations(actor_id,operation_id,fingerprint,result) VALUES(buildkit_private.user_id(),(command->>'operationId')::uuid,fingerprint,result);
 RETURN result;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA buildkit_private FROM PUBLIC;

INSERT INTO public.system_template_publications(id) VALUES ('product-pricing'),('printing-quote'),('solar-estimator'),('event-budget'),('shipping-estimate'),('product-finder'),('eligibility-check');
