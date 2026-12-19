CREATE SCHEMA IF NOT EXISTS buildkit_private;
REVOKE ALL ON SCHEMA buildkit_private FROM PUBLIC;
-- These small SECURITY DEFINER helpers are owned by the migration/table owner.
-- No BYPASSRLS role is created. Runtime must be a separate non-owner role.
-- Control tables used by helpers retain owner access to avoid policy recursion.
-- Business tables use FORCE ROW LEVEL SECURITY.
CREATE FUNCTION buildkit_private.user_id() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.user_id', true), '')::uuid
$$;
CREATE FUNCTION buildkit_private.member_role(target uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT m.role::text FROM public.memberships m
  JOIN public.users u ON u.id=m.user_id JOIN public.workspaces w ON w.id=m.workspace_id
  WHERE m.workspace_id=target AND m.user_id=nullif(current_setting('app.user_id', true), '')::uuid
    AND m.status='active' AND u.disabled_at IS NULL AND w.status='active'
    AND (nullif(current_setting('app.workspace_id', true), '') IS NULL
      OR m.workspace_id::text=current_setting('app.workspace_id', true))
$$;
CREATE FUNCTION buildkit_private.bootstrap(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT nullif(current_setting('app.user_id', true), '') IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.workspaces w WHERE w.id=target
      AND w.xmin::text=pg_current_xact_id()::text
      AND NOT EXISTS (SELECT 1 FROM public.memberships m WHERE m.workspace_id=target)
  )
$$;
CREATE FUNCTION buildkit_private.public_version(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (SELECT 1 FROM public.widgets w JOIN public.workspaces s ON s.id=w.workspace_id
    WHERE w.published_version_id=target AND w.slug=current_setting('app.public_slug', true)
      AND w.status='published' AND w.deleted_at IS NULL AND s.status='active')
  OR EXISTS (SELECT 1 FROM public.preview_tokens t JOIN public.workspaces s ON s.id=t.workspace_id
    WHERE t.version_id=target AND t.token_hash=current_setting('app.token_hash', true)
      AND t.revoked_at IS NULL AND t.expires_at>now() AND s.status='active')
  OR EXISTS (SELECT 1 FROM public.client_approval_requests t JOIN public.workspaces s ON s.id=t.workspace_id
    WHERE t.version_id=target AND t.token_hash=current_setting('app.token_hash', true)
      AND t.revoked_at IS NULL AND t.expires_at>now() AND s.status='active')
$$;
-- The functions above deliberately omit FORCE on their three lookup tables.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE widgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE preview_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_approval_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY user_self ON users FOR ALL USING (id=buildkit_private.user_id()) WITH CHECK (id=buildkit_private.user_id());
CREATE POLICY workspace_read ON workspaces FOR SELECT USING (buildkit_private.member_role(id) IS NOT NULL OR (buildkit_private.user_id() IS NOT NULL AND xmin::text=pg_current_xact_id()::text));
CREATE POLICY workspace_create ON workspaces FOR INSERT WITH CHECK (buildkit_private.user_id() IS NOT NULL);
CREATE POLICY workspace_update ON workspaces FOR UPDATE USING (buildkit_private.member_role(id) IN ('owner','admin')) WITH CHECK (buildkit_private.member_role(id) IN ('owner','admin'));
CREATE POLICY membership_read ON memberships FOR SELECT USING (user_id=buildkit_private.user_id() OR buildkit_private.member_role(workspace_id) IN ('owner','admin'));
CREATE POLICY membership_create ON memberships FOR INSERT WITH CHECK ((user_id=buildkit_private.user_id() AND role='owner' AND buildkit_private.bootstrap(workspace_id)) OR buildkit_private.member_role(workspace_id)='owner');
CREATE POLICY membership_update ON memberships FOR UPDATE USING (buildkit_private.member_role(workspace_id)='owner') WITH CHECK (buildkit_private.member_role(workspace_id)='owner');
DO $$ DECLARE tab text; BEGIN
  FOREACH tab IN ARRAY ARRAY['business_profiles','discovery_sessions','widgets','widget_versions','template_favorites','rate_cards','rate_card_versions','document_upload_jobs','ai_usage_events','workspace_events','analytics_events','leads','preview_tokens','client_approval_requests'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tab);
    IF tab NOT IN ('widgets','preview_tokens','client_approval_requests') THEN
      EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tab);
    END IF;
    EXECUTE format('CREATE POLICY tenant_read ON %I FOR SELECT USING (buildkit_private.member_role(workspace_id) IS NOT NULL)', tab);
    EXECUTE format('CREATE POLICY tenant_insert ON %I FOR INSERT WITH CHECK (buildkit_private.member_role(workspace_id) IN (''owner'',''admin'',''editor''))', tab);
    EXECUTE format('CREATE POLICY tenant_update ON %I FOR UPDATE USING (buildkit_private.member_role(workspace_id) IN (''owner'',''admin'',''editor'')) WITH CHECK (buildkit_private.member_role(workspace_id) IN (''owner'',''admin'',''editor''))', tab);
    EXECUTE format('CREATE POLICY tenant_delete ON %I FOR DELETE USING (buildkit_private.member_role(workspace_id) IN (''owner'',''admin'',''editor''))', tab);
  END LOOP;
END $$;
CREATE POLICY public_widget ON widgets FOR SELECT USING (EXISTS (SELECT 1 FROM public.widget_versions v WHERE v.widget_id=widgets.id AND buildkit_private.public_version(v.id)));
CREATE POLICY public_version ON widget_versions FOR SELECT USING (buildkit_private.public_version(id));
CREATE POLICY preview_by_token ON preview_tokens FOR SELECT USING (token_hash=current_setting('app.token_hash',true) AND revoked_at IS NULL AND expires_at>now());
CREATE POLICY client_by_token ON client_approval_requests FOR SELECT USING (token_hash=current_setting('app.token_hash',true) AND revoked_at IS NULL AND expires_at>now());
CREATE POLICY client_respond ON client_approval_requests FOR UPDATE USING (token_hash=current_setting('app.token_hash',true) AND revoked_at IS NULL AND expires_at>now()) WITH CHECK (token_hash=current_setting('app.token_hash',true));
CREATE POLICY public_lead_insert ON leads FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM widgets w WHERE w.id=widget_id AND w.workspace_id=leads.workspace_id AND w.status='published' AND w.slug=current_setting('app.public_slug',true)));
CREATE POLICY public_event_insert ON analytics_events FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM widgets w WHERE w.id=widget_id AND w.workspace_id=analytics_events.workspace_id AND w.status='published' AND w.slug=current_setting('app.public_slug',true)));
CREATE POLICY public_receipt ON leads FOR SELECT USING (idempotency_key = nullif(current_setting('app.idempotency_key',true),'') AND EXISTS (SELECT 1 FROM widgets w WHERE w.id=widget_id AND w.workspace_id=leads.workspace_id AND w.status='published' AND w.slug=current_setting('app.public_slug',true)));
CREATE POLICY public_submission_event ON workspace_events FOR INSERT WITH CHECK (actor_user_id IS NULL AND action='lead.captured' AND EXISTS (SELECT 1 FROM leads l JOIN widgets w ON w.id=l.widget_id WHERE l.id::text=entity_id AND l.workspace_id=workspace_events.workspace_id AND w.slug=current_setting('app.public_slug',true) AND l.idempotency_key=nullif(current_setting('app.idempotency_key',true),'')));
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA buildkit_private FROM PUBLIC;
