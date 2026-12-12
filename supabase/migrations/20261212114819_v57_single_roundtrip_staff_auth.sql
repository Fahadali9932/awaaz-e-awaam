CREATE OR REPLACE FUNCTION public.v57_staff_login_prepare(
 p_identifier text,p_department text,p_key_hash text,p_client_hash text,p_payload_valid boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE t timestamptz:=clock_timestamp(); n integer; matches integer; found_user uuid; found_email text; account_key text;
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service authorization required' USING ERRCODE='42501'; END IF;
 IF p_client_hash IS NULL OR p_client_hash !~ '^[0-9a-f]{64}$' THEN RETURN jsonb_build_object('allowed',false,'reason','invalid'); END IF;
 IF NOT app_private.v56_take_bucket('edge:staff-exchange:global',120,60) THEN RETURN jsonb_build_object('allowed',false,'reason','rate_limited'); END IF;
 IF random()<0.05 THEN
  DELETE FROM app_private.v56_request_limits q WHERE q.bucket IN (
   SELECT z.bucket FROM app_private.v56_request_limits z WHERE z.updated_at<now()-interval '2 days'
   ORDER BY z.updated_at LIMIT 200 FOR UPDATE SKIP LOCKED
  );
 END IF;
 IF NOT app_private.v56_take_bucket('edge:staff-exchange:'||p_client_hash,20,60) THEN RETURN jsonb_build_object('allowed',false,'reason','rate_limited'); END IF;
 IF p_payload_valid IS DISTINCT FROM true THEN RETURN jsonb_build_object('allowed',false,'reason','invalid'); END IF;
 IF NOT app_private.v56_take_bucket('staff:global:minute',120,60) THEN RETURN jsonb_build_object('allowed',false,'reason','rate_limited'); END IF;
 IF p_key_hash IS NULL OR p_key_hash !~ '^[0-9a-f]{64}$' OR p_identifier IS NULL
    OR length(p_identifier) NOT BETWEEN 1 AND 120 OR p_department IS NULL
    OR p_department NOT IN ('kmc','kwsc','kelectric','ssgc','sswmb','sbca') THEN
  RETURN jsonb_build_object('allowed',false,'reason','invalid');
 END IF;
 DELETE FROM app_private.v24_staff_login_quota q WHERE q.key_hash IN (
  SELECT stale.key_hash FROM app_private.v24_staff_login_quota stale
  WHERE stale.window_started<t-interval '24 hours' ORDER BY stale.window_started LIMIT 32 FOR UPDATE SKIP LOCKED
 );
 INSERT INTO app_private.v24_staff_login_quota(key_hash,window_started,attempts) VALUES(p_key_hash,t,1)
 ON CONFLICT(key_hash) DO UPDATE SET
  window_started=CASE WHEN app_private.v24_staff_login_quota.window_started<=t-interval '15 minutes' THEN t ELSE app_private.v24_staff_login_quota.window_started END,
  attempts=CASE WHEN app_private.v24_staff_login_quota.window_started<=t-interval '15 minutes' THEN 1 ELSE least(11,app_private.v24_staff_login_quota.attempts+1) END
 RETURNING attempts INTO n;
 IF n>10 THEN RETURN jsonb_build_object('allowed',false,'reason','rate_limited'); END IF;
 -- One aggregate lookup replaces the former COUNT query followed by SELECT.
 SELECT count(DISTINCT m.user_id),min(a.id::text)::uuid,min(a.email) INTO matches,found_user,found_email
 FROM public.department_memberships m
 JOIN public.departments d ON d.id=m.department_id
 JOIN auth.users a ON a.id=m.user_id
 JOIN public.profiles p ON p.id=m.user_id
 WHERE m.department_id=p_department AND d.is_active AND m.status='active' AND p.role='department_staff'
 AND (lower(m.staff_username)=p_identifier OR lower(m.employee_id)=p_identifier OR lower(a.email)=p_identifier
  OR EXISTS(SELECT 1 FROM app_private.v32_staff_login_aliases x WHERE x.membership_id=m.id AND x.department_id=m.department_id AND x.alias=p_identifier));
 IF matches<>1 THEN RETURN jsonb_build_object('allowed',true); END IF;
 account_key:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to('v25-account:'||found_user::text,'UTF8')),'hex');
 INSERT INTO app_private.v24_staff_login_quota(key_hash,window_started,attempts) VALUES(account_key,t,1)
 ON CONFLICT(key_hash) DO UPDATE SET
  window_started=CASE WHEN app_private.v24_staff_login_quota.window_started<=t-interval '15 minutes' THEN t ELSE app_private.v24_staff_login_quota.window_started END,
  attempts=CASE WHEN app_private.v24_staff_login_quota.window_started<=t-interval '15 minutes' THEN 1 ELSE least(11,app_private.v24_staff_login_quota.attempts+1) END
 RETURNING attempts INTO n;
 IF n>10 THEN RETURN jsonb_build_object('allowed',false,'reason','rate_limited'); END IF;
 RETURN jsonb_build_object('allowed',true,'user_id',found_user,'email',found_email);
END
$function$;
REVOKE ALL ON FUNCTION public.v57_staff_login_prepare(text,text,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v57_staff_login_prepare(text,text,text,text,boolean) TO service_role;
COMMENT ON FUNCTION public.v57_staff_login_prepare(text,text,text,text,boolean)
 IS 'Service-only atomic staff credential preparation. Preserves V56 network/global quotas and V24/V25 identifier/account limits; does not verify passwords.';

CREATE OR REPLACE FUNCTION public.v57_staff_session_identity(p_expected_role text,p_expected_department text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $function$
DECLARE v_user uuid:=auth.uid(); v_claims jsonb:=auth.jwt(); v_aal text; v_profile record; v_membership record;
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
 -- Existing role-specific gates remain authoritative, including officer password-reset rules and AAL2 HOD checks.
 IF p_expected_role='officer' AND NOT public.v16_staff_operational_access(v_user,p_expected_department,'officer') THEN RETURN NULL; END IF;
 IF p_expected_role='head' AND v_aal='aal2' AND NOT public.v16_staff_operational_access(v_user,p_expected_department,'head') THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('role',p_expected_role,'department',v_membership.department_id,'full_name',v_membership.full_name,
  'username',v_membership.staff_username,'must_change_password',v_membership.must_change_password);
END
$function$;
REVOKE ALL ON FUNCTION public.v57_staff_session_identity(text,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.v57_staff_session_identity(text,text) TO authenticated;
COMMENT ON FUNCTION public.v57_staff_session_identity(text,text)
 IS 'Authenticated, uncached staff identity projection. Replaces separate profile, membership, live-session and role requests while preserving existing gates.';

CREATE OR REPLACE FUNCTION app_private.v57_staff_session_identity(p_expected_role text,p_expected_department text)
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
REVOKE ALL ON FUNCTION app_private.v57_staff_session_identity(text,text) FROM PUBLIC,anon,service_role;
GRANT USAGE ON SCHEMA app_private TO authenticated;
GRANT EXECUTE ON FUNCTION app_private.v57_staff_session_identity(text,text) TO authenticated;
COMMENT ON FUNCTION app_private.v57_staff_session_identity(text,text)
 IS 'Private SECURITY DEFINER identity gate; only callable by authenticated sessions and invoked through the public invoker wrapper.';

CREATE OR REPLACE FUNCTION public.v57_staff_session_identity(p_expected_role text,p_expected_department text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $function$
 SELECT app_private.v57_staff_session_identity(p_expected_role,p_expected_department);
$function$;
REVOKE ALL ON FUNCTION public.v57_staff_session_identity(text,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.v57_staff_session_identity(text,text) TO authenticated;
COMMENT ON FUNCTION public.v57_staff_session_identity(text,text)
 IS 'SECURITY INVOKER PostgREST wrapper for the private, provider-verified staff identity gate.';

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
