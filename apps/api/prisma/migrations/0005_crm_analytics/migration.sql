ALTER TABLE leads ADD COLUMN revision integer NOT NULL DEFAULT 1, ADD COLUMN follow_up_at timestamptz, ADD COLUMN anonymized_at timestamptz, ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE analytics_events ADD COLUMN client_event_id uuid, ADD COLUMN session_key text, ADD COLUMN source text NOT NULL DEFAULT 'direct', ADD COLUMN device text NOT NULL DEFAULT 'unknown', ADD COLUMN country text NOT NULL DEFAULT 'unknown';
CREATE UNIQUE INDEX analytics_event_dedup ON analytics_events(widget_id,event_type,client_event_id);
CREATE TABLE lead_notes(id uuid PRIMARY KEY,workspace_id uuid NOT NULL REFERENCES workspaces(id),lead_id uuid NOT NULL REFERENCES leads(id),actor_user_id uuid NOT NULL,body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX lead_notes_workspace ON lead_notes(workspace_id,lead_id,created_at);
CREATE INDEX leads_follow_up ON leads(workspace_id,follow_up_at) WHERE anonymized_at IS NULL;
CREATE TABLE notification_preferences(id uuid PRIMARY KEY,workspace_id uuid NOT NULL REFERENCES workspaces(id),user_id uuid NOT NULL,email text NOT NULL,enabled boolean NOT NULL DEFAULT false,token_version integer NOT NULL DEFAULT 1,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(workspace_id,user_id));
CREATE TABLE notification_outbox(id uuid PRIMARY KEY,workspace_id uuid NOT NULL REFERENCES workspaces(id),lead_id uuid NOT NULL REFERENCES leads(id),preference_id uuid NOT NULL REFERENCES notification_preferences(id),status text NOT NULL DEFAULT 'pending',attempts integer NOT NULL DEFAULT 0,lease_token uuid,lease_expires_at timestamptz,next_attempt_at timestamptz NOT NULL DEFAULT now(),delivered_at timestamptz,error_code text,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(lead_id,preference_id));
CREATE INDEX notification_outbox_due ON notification_outbox(status,next_attempt_at);
DROP POLICY tenant_read ON leads;
CREATE POLICY crm_read ON leads FOR SELECT USING(buildkit_private.member_role(workspace_id) IN('owner','admin','editor'));
DO $$ DECLARE tab text; BEGIN
 FOREACH tab IN ARRAY ARRAY['lead_notes','notification_preferences','notification_outbox'] LOOP
 EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',tab);
 EXECUTE format('CREATE POLICY tenant_read ON %I FOR SELECT USING(buildkit_private.member_role(workspace_id) IN(''owner'',''admin'',''editor''))',tab);
 EXECUTE format('CREATE POLICY tenant_write ON %I FOR ALL USING(buildkit_private.member_role(workspace_id) IN(''owner'',''admin'',''editor'')) WITH CHECK(buildkit_private.member_role(workspace_id) IN(''owner'',''admin'',''editor''))',tab);
 END LOOP;
END $$;
DROP POLICY tenant_read ON notification_preferences;
DROP POLICY tenant_write ON notification_preferences;
CREATE POLICY own_preference ON notification_preferences FOR ALL USING(user_id=buildkit_private.user_id() AND buildkit_private.member_role(workspace_id) IN('owner','admin','editor')) WITH CHECK(user_id=buildkit_private.user_id() AND buildkit_private.member_role(workspace_id) IN('owner','admin','editor'));
ALTER TABLE lead_notes FORCE ROW LEVEL SECURITY;
