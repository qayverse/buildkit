DROP POLICY tenant_read ON template_favorites;
DROP POLICY tenant_insert ON template_favorites;
DROP POLICY tenant_update ON template_favorites;
DROP POLICY tenant_delete ON template_favorites;
CREATE POLICY favorites_self ON template_favorites FOR ALL
USING (user_id=buildkit_private.user_id() AND buildkit_private.member_role(workspace_id) IS NOT NULL)
WITH CHECK (user_id=buildkit_private.user_id() AND buildkit_private.member_role(workspace_id) IS NOT NULL);
