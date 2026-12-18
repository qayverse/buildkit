CREATE OR REPLACE FUNCTION buildkit_private.admin_action(command jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE scope jsonb; target_id uuid; expected text; actual text; target_status text; enabled_now boolean; prior record; result jsonb; fingerprint text; BEGIN
 scope:=buildkit_private.admin_scope();
 IF scope IS NULL THEN INSERT INTO buildkit_private.admin_audit(actor_id,action,reason) VALUES(buildkit_private.user_id(),'action.denied','Platform role, MFA or support grant missing'); RETURN jsonb_build_object('error','ADMIN_ACCESS_REQUIRED'); END IF;
 INSERT INTO buildkit_private.admin_audit(actor_id,grant_id,action,target,reason) VALUES(buildkit_private.user_id(),(scope->>'id')::uuid,'action.requested',command->>'id',left(command->>'reason',1000));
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
   PERFORM 1 FROM public.users WHERE id=target_id FOR UPDATE;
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

REVOKE ALL ON FUNCTION buildkit_private.admin_action(jsonb) FROM PUBLIC;
