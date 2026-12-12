-- DISPOSABLE LOCAL SUPABASE ONLY. Never apply to a hosted database.
-- Production policy/function definitions captured from V58A, with a minimal synthetic schema.
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK(role IN ('citizen','department_staff','main_admin'));
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name text;
CREATE SCHEMA app_private;
CREATE TABLE public.departments(id text PRIMARY KEY,is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.department_memberships(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES public.profiles(id),department_id text NOT NULL REFERENCES public.departments(id),staff_role text NOT NULL,status text NOT NULL,must_change_password boolean NOT NULL DEFAULT false,credential_reset_at timestamptz);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name text;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK(role IN ('citizen','department_staff','main_admin'));
ALTER TABLE public.department_memberships ADD COLUMN IF NOT EXISTS staff_username text;
CREATE TABLE public.complaints(id uuid PRIMARY KEY,citizen_id uuid REFERENCES public.profiles(id),assigned_department_id text,assigned_department_ids text[],status text,description text,sanitized_description text,claim_code_hash text,guest_tracking_hash text,is_demonstration boolean NOT NULL DEFAULT false);
CREATE TABLE public.complaint_citizen_private(complaint_id uuid PRIMARY KEY REFERENCES public.complaints(id),raw_description text);
CREATE TABLE public.department_work_orders(id uuid PRIMARY KEY,department_id text,officer_id uuid REFERENCES public.profiles(id));
CREATE TABLE public.department_work_order_reports(order_id uuid REFERENCES public.department_work_orders(id),complaint_id uuid REFERENCES public.complaints(id),PRIMARY KEY(order_id,complaint_id));
DROP POLICY IF EXISTS citizen_self ON public.profiles;
CREATE OR REPLACE FUNCTION app_private.v56_live_session(p_user uuid, p_aal text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT coalesce(p_user IS NOT NULL AND p_user=auth.uid() AND EXISTS(
  SELECT 1 FROM auth.sessions s WHERE s.user_id=p_user AND s.id::text=auth.jwt()->>'session_id'
  AND (s.not_after IS NULL OR s.not_after>now())
  AND (p_aal IS NULL OR (s.aal::text=p_aal AND auth.jwt()->>'aal'=p_aal))
 ),false);
$function$;
CREATE OR REPLACE FUNCTION public.v56_session_active()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT app_private.v56_live_session(auth.uid(),NULL);
$function$;
CREATE OR REPLACE FUNCTION public.is_main_admin(p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT coalesce(p_user_id IS NOT NULL
   AND p_user_id=(SELECT auth.uid())
   AND app_private.v56_live_session(p_user_id,'aal2')
   AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_user_id AND p.role='main_admin'),false);
$function$;
CREATE OR REPLACE FUNCTION public.v16_staff_operational_access(p_user uuid, p_department text, p_required_role text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT coalesce(p_user IS NOT NULL AND p_user=auth.uid() AND (
  (auth.jwt()->>'aal'='aal2' AND p_required_role IS DISTINCT FROM 'officer' AND public.is_main_admin(p_user))
  OR EXISTS (
   SELECT 1 FROM public.department_memberships m JOIN public.departments d ON d.id=m.department_id
   WHERE m.user_id=p_user AND m.department_id=p_department AND m.status='active' AND d.is_active
   AND (p_required_role IS NULL OR m.staff_role=p_required_role)
   AND (
    (m.staff_role='head' AND app_private.v56_live_session(p_user,'aal2'))
    OR (m.staff_role='officer' AND NOT m.must_change_password
      AND auth.jwt()->>'aal' IN ('aal1','aal2')
      AND EXISTS (SELECT 1 FROM auth.sessions s WHERE s.user_id=p_user
        AND s.id::text=auth.jwt()->>'session_id'
        AND (s.not_after IS NULL OR s.not_after>now())
        AND (m.credential_reset_at IS NULL OR s.created_at>=m.credential_reset_at)))
   )
  )
 ),false);
$function$;
-- Mirrors the V57 public invoker wrapper and dedicated, non-exposed identity schema.
CREATE SCHEMA app_auth_private;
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
   IF NOT FOUND OR v_profile.role IS DISTINCT FROM 'main_admin' THEN RETURN NULL; END IF;
   IF v_aal='aal2' AND NOT public.is_main_admin(v_user) THEN RETURN NULL; END IF;
   RETURN jsonb_build_object('role','admin','department',NULL,'full_name',v_profile.full_name);
  END IF;
  IF p_expected_department IS NULL OR p_expected_department NOT IN ('kmc','kwsc','kelectric','ssgc','sswmb','sbca') THEN RETURN NULL; END IF;
  SELECT p.role AS profile_role,p.full_name,m.staff_role,m.status,m.must_change_password,m.staff_username,m.department_id,d.is_active,
         count(*) OVER() AS membership_count
  INTO v_membership FROM public.profiles p JOIN public.department_memberships m ON m.user_id=p.id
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
CREATE OR REPLACE FUNCTION public.v57_staff_session_identity(p_expected_role text,p_expected_department text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
 AS $function$ SELECT app_auth_private.v57_staff_session_identity(p_expected_role,p_expected_department); $function$;
REVOKE ALL ON FUNCTION public.v57_staff_session_identity(text,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.v57_staff_session_identity(text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.v1318_is_department_head(p_department text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT app_private.v56_live_session(auth.uid(),'aal2') AND (
    public.is_main_admin(auth.uid()) OR EXISTS (
      SELECT 1 FROM public.department_memberships m
      JOIN public.departments d ON d.id = m.department_id
      WHERE m.user_id = auth.uid()
        AND m.department_id = p_department
        AND m.status = 'active'
        AND d.is_active = true
        AND m.staff_role = 'head'
    )
  );
$function$;
CREATE OR REPLACE FUNCTION public.v1318_can_view_order(p_order uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT EXISTS (SELECT 1 FROM public.department_work_orders o WHERE o.id=p_order
  AND auth.uid() IS NOT NULL AND (
    public.v1318_is_department_head(o.department_id)
    OR (o.officer_id=auth.uid() AND public.v16_staff_operational_access(auth.uid(),o.department_id,'officer'))
  ));
$function$;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON SCHEMA app_auth_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA app_auth_private TO authenticated;
GRANT EXECUTE ON FUNCTION app_auth_private.v57_staff_session_identity(text,text) TO authenticated;
REVOKE ALL ON FUNCTION app_private.v56_live_session(p_user uuid, p_aal text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.v56_session_active() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v56_session_active() TO authenticated;
REVOKE ALL ON FUNCTION public.is_main_admin(p_user_id uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.is_main_admin(p_user_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.v16_staff_operational_access(p_user uuid, p_department text, p_required_role text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v16_staff_operational_access(p_user uuid, p_department text, p_required_role text) TO authenticated;
REVOKE ALL ON FUNCTION public.v1318_is_department_head(p_department text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v1318_is_department_head(p_department text) TO authenticated;
REVOKE ALL ON FUNCTION public.v1318_can_view_order(p_order uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v1318_can_view_order(p_order uuid) TO authenticated;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profiles FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.department_memberships ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.department_memberships FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.department_memberships TO service_role;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.departments FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.departments TO service_role;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.complaints FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.complaints TO service_role;
ALTER TABLE public.complaint_citizen_private ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.complaint_citizen_private FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.complaint_citizen_private TO service_role;
ALTER TABLE public.department_work_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.department_work_orders FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.department_work_orders TO service_role;
ALTER TABLE public.department_work_order_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.department_work_order_reports FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.department_work_order_reports TO service_role;
GRANT SELECT(id,role,email,full_name),UPDATE(email,full_name) ON public.profiles TO authenticated;
GRANT SELECT ON public.department_memberships,public.department_work_orders,public.department_work_order_reports,public.complaint_citizen_private TO authenticated;
GRANT SELECT(id,citizen_id,assigned_department_id,assigned_department_ids,status,description,sanitized_description,is_demonstration) ON public.complaints TO authenticated;
GRANT SELECT ON public.departments TO anon,authenticated;
CREATE POLICY "Citizens can select own private details" ON public.complaint_citizen_private AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM complaints c
  WHERE ((c.id = complaint_citizen_private.complaint_id) AND (c.citizen_id = auth.uid())))));
CREATE POLICY "Citizens can update own private details" ON public.complaint_citizen_private AS PERMISSIVE FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM complaints c
  WHERE ((c.id = complaint_citizen_private.complaint_id) AND (c.citizen_id = auth.uid()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM complaints c
  WHERE ((c.id = complaint_citizen_private.complaint_id) AND (c.citizen_id = auth.uid())))));
CREATE POLICY "Main admins can delete citizen private details" ON public.complaint_citizen_private AS PERMISSIVE FOR DELETE TO authenticated USING (is_main_admin(auth.uid()));
CREATE POLICY "Main admins can insert private details" ON public.complaint_citizen_private AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (is_main_admin(auth.uid()));
CREATE POLICY "Main admins can select citizen private details" ON public.complaint_citizen_private AS PERMISSIVE FOR SELECT TO authenticated USING (is_main_admin(auth.uid()));
CREATE POLICY "Main admins can update citizen private details" ON public.complaint_citizen_private AS PERMISSIVE FOR UPDATE TO authenticated USING (is_main_admin(auth.uid())) WITH CHECK (is_main_admin(auth.uid()));
CREATE POLICY "v56_require_live_session" ON public.complaint_citizen_private AS RESTRICTIVE FOR ALL TO authenticated USING (( SELECT v56_session_active() AS v56_session_active)) WITH CHECK (( SELECT v56_session_active() AS v56_session_active));
CREATE POLICY "Citizens can select own complaints" ON public.complaints AS PERMISSIVE FOR SELECT TO authenticated USING ((citizen_id = auth.uid()));
CREATE POLICY "Main admins can delete complaints" ON public.complaints AS PERMISSIVE FOR DELETE TO authenticated USING (is_main_admin(auth.uid()));
CREATE POLICY "Main admins can insert complaints" ON public.complaints AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (is_main_admin(auth.uid()));
CREATE POLICY "Main admins can select all complaints" ON public.complaints AS PERMISSIVE FOR SELECT TO authenticated USING (is_main_admin(auth.uid()));
CREATE POLICY "Main admins can update complaints" ON public.complaints AS PERMISSIVE FOR UPDATE TO authenticated USING (is_main_admin(auth.uid())) WITH CHECK (is_main_admin(auth.uid()));
CREATE POLICY "v1318_staff_case_read" ON public.complaints AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM (department_memberships m
     JOIN departments d ON ((d.id = m.department_id)))
  WHERE ((m.user_id = auth.uid()) AND (m.status = 'active'::text) AND d.is_active AND (((m.staff_role = 'head'::text) AND v16_staff_operational_access(auth.uid(), m.department_id, 'head'::text) AND ((m.department_id = complaints.assigned_department_id) OR (m.department_id = ANY (COALESCE(complaints.assigned_department_ids, ARRAY[]::text[]))) OR ((m.department_id = 'kmc'::text) AND (complaints.status = 'under_review'::text)))) OR ((m.staff_role = 'officer'::text) AND v16_staff_operational_access(auth.uid(), m.department_id, 'officer'::text) AND (EXISTS ( SELECT 1
           FROM (department_work_orders o
             JOIN department_work_order_reports r ON ((r.order_id = o.id)))
          WHERE ((r.complaint_id = complaints.id) AND (o.officer_id = auth.uid()) AND (o.department_id = m.department_id))))))))));
CREATE POLICY "v56_require_live_session" ON public.complaints AS RESTRICTIVE FOR ALL TO authenticated USING (( SELECT v56_session_active() AS v56_session_active)) WITH CHECK (( SELECT v56_session_active() AS v56_session_active));
CREATE POLICY "Main admins can view and manage all memberships" ON public.department_memberships AS PERMISSIVE FOR ALL TO public USING (is_main_admin(auth.uid()));
CREATE POLICY "Staff can read own active membership" ON public.department_memberships AS PERMISSIVE FOR SELECT TO public USING (((user_id = auth.uid()) OR is_main_admin(auth.uid())));
CREATE POLICY "v56_require_live_session" ON public.department_memberships AS RESTRICTIVE FOR ALL TO authenticated USING (( SELECT v56_session_active() AS v56_session_active)) WITH CHECK (( SELECT v56_session_active() AS v56_session_active));
CREATE POLICY "v1318_links_read" ON public.department_work_order_reports AS PERMISSIVE FOR SELECT TO authenticated USING (v1318_can_view_order(order_id));
CREATE POLICY "v56_require_live_session" ON public.department_work_order_reports AS RESTRICTIVE FOR ALL TO authenticated USING (( SELECT v56_session_active() AS v56_session_active)) WITH CHECK (( SELECT v56_session_active() AS v56_session_active));
CREATE POLICY "v1318_orders_read" ON public.department_work_orders AS PERMISSIVE FOR SELECT TO authenticated USING (v1318_can_view_order(id));
CREATE POLICY "v56_require_live_session" ON public.department_work_orders AS RESTRICTIVE FOR ALL TO authenticated USING (( SELECT v56_session_active() AS v56_session_active)) WITH CHECK (( SELECT v56_session_active() AS v56_session_active));
CREATE POLICY "Anyone can view active departments" ON public.departments AS PERMISSIVE FOR SELECT TO anon, authenticated USING ((is_active = true));
CREATE POLICY "Main admins can manage departments" ON public.departments AS PERMISSIVE FOR ALL TO authenticated USING (is_main_admin(( SELECT auth.uid() AS uid))) WITH CHECK (is_main_admin(( SELECT auth.uid() AS uid)));
CREATE POLICY "Main admins can manage all profiles" ON public.profiles AS PERMISSIVE FOR ALL TO public USING (is_main_admin(auth.uid()));
CREATE POLICY "Users can read own profile" ON public.profiles AS PERMISSIVE FOR SELECT TO public USING (((id = auth.uid()) OR is_main_admin(auth.uid())));
CREATE POLICY "Users can update own display profile" ON public.profiles AS PERMISSIVE FOR UPDATE TO authenticated USING ((id = ( SELECT auth.uid() AS uid))) WITH CHECK ((id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "v56_require_live_session" ON public.profiles AS RESTRICTIVE FOR ALL TO authenticated USING (( SELECT v56_session_active() AS v56_session_active)) WITH CHECK (( SELECT v56_session_active() AS v56_session_active));
-- Local-only test helper. Used exclusively with the ephemeral local service role.
CREATE FUNCTION public.qa_revoke_test_sessions(p_user uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ DELETE FROM auth.sessions WHERE user_id=p_user; $$;
REVOKE ALL ON FUNCTION public.qa_revoke_test_sessions(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qa_revoke_test_sessions(uuid) TO service_role;
