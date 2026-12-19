ALTER TABLE users ADD COLUMN email text,ADD COLUMN preferences jsonb NOT NULL DEFAULT '{}',ADD COLUMN revision integer NOT NULL DEFAULT 1;
ALTER TABLE memberships ADD COLUMN revision integer NOT NULL DEFAULT 1;
ALTER TABLE widgets ADD COLUMN profile_bindings jsonb NOT NULL DEFAULT '{}';
ALTER TABLE notification_preferences ADD COLUMN digest_enabled boolean NOT NULL DEFAULT false,ADD COLUMN next_digest_at timestamptz;
ALTER TABLE notification_outbox ALTER COLUMN lead_id DROP NOT NULL;
ALTER TABLE notification_outbox ADD COLUMN kind text NOT NULL DEFAULT 'lead',ADD COLUMN dedup_key text UNIQUE,ADD COLUMN period_start timestamptz,ADD COLUMN period_end timestamptz;
CREATE TABLE business_profile_versions(id uuid PRIMARY KEY,workspace_id uuid NOT NULL REFERENCES workspaces(id),revision integer NOT NULL,snapshot jsonb NOT NULL,actor_user_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(workspace_id,revision));
CREATE TABLE team_invitations(id uuid PRIMARY KEY,workspace_id uuid NOT NULL REFERENCES workspaces(id),email text NOT NULL,role "MembershipRole" NOT NULL,token_hash text UNIQUE NOT NULL,token_encrypted text NOT NULL,status text NOT NULL DEFAULT 'pending',revision integer NOT NULL DEFAULT 1,invited_by_user_id uuid NOT NULL,accepted_by_user_id uuid,expires_at timestamptz NOT NULL,delivery_status text NOT NULL DEFAULT 'pending',attempts integer NOT NULL DEFAULT 0,lease_token uuid,lease_expires_at timestamptz,next_attempt_at timestamptz NOT NULL DEFAULT now(),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX team_invitations_workspace_id_created_at_idx ON team_invitations(workspace_id,created_at);
CREATE UNIQUE INDEX team_invitation_pending_email ON team_invitations(workspace_id,lower(email)) WHERE status='pending';
CREATE TABLE webhook_endpoints(id uuid PRIMARY KEY,workspace_id uuid NOT NULL REFERENCES workspaces(id),url text NOT NULL,secret_encrypted text NOT NULL,secret_hint text NOT NULL,events jsonb NOT NULL,enabled boolean NOT NULL DEFAULT true,revision integer NOT NULL DEFAULT 1,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX webhook_endpoints_workspace_id_created_at_idx ON webhook_endpoints(workspace_id,created_at);
CREATE TABLE webhook_deliveries(id uuid PRIMARY KEY,workspace_id uuid NOT NULL REFERENCES workspaces(id),endpoint_id uuid NOT NULL REFERENCES webhook_endpoints(id),event_id uuid NOT NULL,payload jsonb NOT NULL,status text NOT NULL DEFAULT 'pending',attempts integer NOT NULL DEFAULT 0,http_status integer,lease_token uuid,lease_expires_at timestamptz,next_attempt_at timestamptz NOT NULL DEFAULT now(),created_at timestamptz NOT NULL DEFAULT now(),delivered_at timestamptz,UNIQUE(endpoint_id,event_id));
CREATE INDEX webhook_deliveries_status_next_attempt_at_idx ON webhook_deliveries(status,next_attempt_at);
-- Deletion receipts intentionally survive the deleted workspace/account.
CREATE TABLE data_deletion_requests(id uuid PRIMARY KEY,user_id uuid NOT NULL,workspace_id uuid,scope text NOT NULL CHECK(scope IN('workspace','account')),token_hash text NOT NULL,status text NOT NULL DEFAULT 'pending',payload jsonb NOT NULL DEFAULT '{}',expires_at timestamptz NOT NULL,attempts integer NOT NULL DEFAULT 0,lease_token uuid,lease_expires_at timestamptz,next_attempt_at timestamptz NOT NULL DEFAULT now(),created_at timestamptz NOT NULL DEFAULT now(),completed_at timestamptz);
CREATE INDEX data_deletion_requests_user_id_created_at_idx ON data_deletion_requests(user_id,created_at);
DO $$DECLARE tab text;BEGIN
 FOREACH tab IN ARRAY ARRAY['business_profile_versions','team_invitations','webhook_endpoints','webhook_deliveries'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',tab);
  EXECUTE format('CREATE POLICY workspace_read ON %I FOR SELECT USING(buildkit_private.member_role(workspace_id) IN(''owner'',''admin''))',tab);
  EXECUTE format('CREATE POLICY workspace_write ON %I FOR ALL USING(buildkit_private.member_role(workspace_id) IN(''owner'',''admin'')) WITH CHECK(buildkit_private.member_role(workspace_id) IN(''owner'',''admin''))',tab);
 END LOOP;
END $$;
-- Editors may snapshot their own profile changes, not manage teams or secrets.
CREATE POLICY profile_editor ON business_profile_versions FOR ALL USING(buildkit_private.member_role(workspace_id)='editor') WITH CHECK(buildkit_private.member_role(workspace_id)='editor');
ALTER TABLE business_profile_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE data_deletion_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY deletion_request_self ON data_deletion_requests FOR ALL USING(user_id=buildkit_private.user_id()) WITH CHECK(user_id=buildkit_private.user_id());
CREATE POLICY team_profile_read ON users FOR SELECT USING(EXISTS(SELECT 1 FROM memberships m WHERE m.user_id=users.id AND m.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND buildkit_private.member_role(m.workspace_id) IN('owner','admin')));
DROP POLICY membership_create ON memberships;
DROP POLICY membership_update ON memberships;
CREATE POLICY membership_create ON memberships FOR INSERT WITH CHECK((user_id=buildkit_private.user_id() AND role='owner' AND buildkit_private.bootstrap(workspace_id)) OR buildkit_private.member_role(workspace_id)='owner' OR(buildkit_private.member_role(workspace_id)='admin' AND role<>'owner'));
CREATE POLICY membership_update ON memberships FOR UPDATE USING(buildkit_private.member_role(workspace_id)='owner' OR(buildkit_private.member_role(workspace_id)='admin' AND role<>'owner')) WITH CHECK(buildkit_private.member_role(workspace_id)='owner' OR(buildkit_private.member_role(workspace_id)='admin' AND role<>'owner'));
