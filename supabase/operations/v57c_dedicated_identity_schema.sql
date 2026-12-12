CREATE SCHEMA IF NOT EXISTS app_auth_private AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA app_auth_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA app_auth_private TO authenticated;
CREATE OR REPLACE FUNCTION app_auth_private.v57_staff_session_identity(p_expected_role text,p_expected_department text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $function$
DECLARE v_user uuid:=auth.uid();v_claims jsonb:=auth.jwt();v_aal text;v_profile record;v_membership record;
BEGIN
 v_aal:=v_claims->>'aal';
 IF v_user IS NULL OR v_claims->>'role' IS DISTINCT FROM 'authenticated'
    OR v_aal IS NULL OR v_aal NOT IN ('aal1','aal2') OR p_expected_role IS NULL
    OR p_expected_role NOT IN ('head','officer','admin') THEN RETURN NULL; END IF;
 IF NOT app_private.v56_live_session(v_user,NULL) THEN RETURN NULL; END IF;
 IF p_expected_role='admin' THEN
  IF p_expected_department IS NOT NULL THEN RETURN NULL; END IF;
  SELECT p.role,p.full_name INTO v_profile FROM public.profiles p WHERE p.id=v_user;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v_profile.role IS DISTINCT FROM 'main_admin' THEN RETURN NULL; END IF;
  IF v_aal='aal2' AND NOT public.is_main_admin(v_user) THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('role','admin','department',NULL,'full_name',v_profile.full_name);
 END IF;
 IF p_expected_department IS NULL OR p_expected_department NOT IN ('kmc','kwsc','kelectric','ssgc','sswmb','sbca') THEN RETURN NULL; END IF;
 SELECT p.role AS profile_role,p.full_name,m.staff_role,m.status,m.must_change_password,m.staff_username,m.department_id,d.is_active,
        count(*) OVER() AS membership_count
 INTO v_membership
 FROM public.profiles p JOIN public.department_memberships m ON m.user_id=p.id
 JOIN public.departments d ON d.id=m.department_id
 WHERE p.id=v_user AND m.department_id=p_expected_department LIMIT 2;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF v_membership.membership_count<>1 OR v_membership.profile_role IS DISTINCT FROM 'department_staff'
    OR v_membership.staff_role IS DISTINCT FROM p_expected_role OR v_membership.status IS DISTINCT FROM 'active'
    OR v_membership.department_id IS DISTINCT FROM p_expected_department OR v_membership.is_active IS DISTINCT FROM true THEN RETURN NULL; END IF;
 IF p_expected_role='officer' AND NOT public.v16_staff_operational_access(v_user,p_expected_department,'officer') THEN RETURN NULL; END IF;
 IF p_expected_role='head' AND v_aal='aal2' AND NOT public.v16_staff_operational_access(v_user,p_expected_department,'head') THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('role',p_expected_role,'department',v_membership.department_id,'full_name',v_membership.full_name,
  'username',v_membership.staff_username,'must_change_password',v_membership.must_change_password);
END
$function$;
REVOKE ALL ON FUNCTION app_auth_private.v57_staff_session_identity(text,text) FROM PUBLIC,anon,service_role;
GRANT USAGE ON SCHEMA app_private TO authenticated;
GRANT EXECUTE ON FUNCTION app_auth_private.v57_staff_session_identity(text,text) TO authenticated;
COMMENT ON FUNCTION app_auth_private.v57_staff_session_identity(text,text)
 IS 'Private SECURITY DEFINER identity gate; only callable by authenticated sessions and invoked through the public invoker wrapper.';


CREATE OR REPLACE FUNCTION public.v57_staff_session_identity(p_expected_role text,p_expected_department text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $function$
 SELECT app_auth_private.v57_staff_session_identity(p_expected_role,p_expected_department);
$function$;
REVOKE ALL ON FUNCTION public.v57_staff_session_identity(text,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.v57_staff_session_identity(text,text) TO authenticated;
COMMENT ON FUNCTION public.v57_staff_session_identity(text,text)
 IS 'SECURITY INVOKER PostgREST wrapper for the private, provider-verified staff identity gate.';

-- Restore app_private schema isolation; the only exposed wrapper now targets app_auth_private.
REVOKE EXECUTE ON FUNCTION app_private.v57_staff_session_identity(text,text) FROM authenticated;
REVOKE USAGE ON SCHEMA app_private FROM authenticated;
DROP FUNCTION app_private.v57_staff_session_identity(text,text);
