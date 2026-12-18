CREATE FUNCTION buildkit_private.preview_invitation(hash text) RETURNS TABLE("workspaceId" uuid,"workspaceName" text,role text,"expiresAt" timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$SELECT w.id,w.name,i.role::text,i.expires_at FROM public.team_invitations i JOIN public.workspaces w ON w.id=i.workspace_id WHERE i.token_hash=hash AND i.status='pending' AND i.expires_at>now() AND w.status='active'$$;
CREATE FUNCTION buildkit_private.accept_invitation(hash text) RETURNS TABLE("workspaceId" uuid,"membershipId" uuid,role text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE invite public.team_invitations%ROWTYPE;actor uuid:=buildkit_private.user_id();member public.memberships%ROWTYPE;recipient_email text;old_user text:=coalesce(current_setting('app.user_id',true),'');old_workspace text:=coalesce(current_setting('app.workspace_id',true),'');
BEGIN
 IF actor IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='BK403';END IF;
 SELECT * INTO invite FROM public.team_invitations WHERE token_hash=hash;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVITATION_UNAVAILABLE' USING ERRCODE='BK403';END IF;
 PERFORM 1 FROM public.workspaces WHERE id=invite.workspace_id AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'WORKSPACE_UNAVAILABLE' USING ERRCODE='BK403';END IF;
 SELECT * INTO invite FROM public.team_invitations WHERE id=invite.id FOR UPDATE;
 SELECT lower(email) INTO recipient_email FROM public.users WHERE id=actor AND disabled_at IS NULL;
 IF recipient_email IS NULL OR recipient_email<>lower(invite.email) THEN RAISE EXCEPTION 'INVITED_ACCOUNT_REQUIRED' USING ERRCODE='BK403';END IF;
 SELECT * INTO member FROM public.memberships WHERE workspace_id=invite.workspace_id AND user_id=actor;
 IF invite.status='accepted' AND invite.accepted_by_user_id=actor AND member.status='active' THEN RETURN QUERY SELECT invite.workspace_id,member.id,member.role::text;RETURN;END IF;
 IF invite.status<>'pending' THEN RAISE EXCEPTION 'INVITATION_USED' USING ERRCODE='BK409';END IF;
 IF invite.expires_at<=now() THEN RAISE EXCEPTION 'INVITATION_EXPIRED' USING ERRCODE='BK410';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.memberships WHERE workspace_id=invite.workspace_id AND user_id=invite.invited_by_user_id AND status='active' AND memberships.role IN('owner','admin')) THEN RAISE EXCEPTION 'INVITER_ACCESS_REVOKED' USING ERRCODE='BK403';END IF;
 IF member.id IS NULL OR member.status<>'active' THEN
  IF(SELECT count(*) FROM public.memberships WHERE workspace_id=invite.workspace_id AND status='active')>=50 THEN RAISE EXCEPTION 'TEAM_CAPACITY' USING ERRCODE='BK409';END IF;
  INSERT INTO public.memberships(id,workspace_id,user_id,role,status,updated_at) VALUES(gen_random_uuid(),invite.workspace_id,actor,invite.role,'active',now()) ON CONFLICT(workspace_id,user_id) DO UPDATE SET role=EXCLUDED.role,status='active',revision=memberships.revision+1,updated_at=now() RETURNING * INTO member;
 END IF;
 UPDATE public.team_invitations SET status='accepted',accepted_by_user_id=actor,token_encrypted='',revision=revision+1,updated_at=now() WHERE id=invite.id;
 PERFORM set_config('app.user_id',invite.invited_by_user_id::text,true),set_config('app.workspace_id',invite.workspace_id::text,true);
 INSERT INTO public.workspace_events(id,workspace_id,actor_user_id,action,entity_type,entity_id,summary,metadata) VALUES(gen_random_uuid(),invite.workspace_id,actor,'team.invitation_accepted','membership',member.id::text,'Accepted a team invitation',jsonb_build_object('role',member.role));
 PERFORM set_config('app.user_id',old_user,true),set_config('app.workspace_id',old_workspace,true);
 RETURN QUERY SELECT invite.workspace_id,member.id,member.role::text;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('app.user_id',old_user,true),set_config('app.workspace_id',old_workspace,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION buildkit_private.preview_invitation(text),buildkit_private.accept_invitation(text) FROM PUBLIC;
