-- V56A: server-side session revocation, one-time staff credential delivery, narrative boundary.
-- Existing passwords remain valid; only recoverable copies are retired.
CREATE OR REPLACE FUNCTION app_private.v56_live_session(p_user uuid,p_aal text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(p_user IS NOT NULL AND p_user=auth.uid() AND EXISTS(
  SELECT 1 FROM auth.sessions s WHERE s.user_id=p_user AND s.id::text=auth.jwt()->>'session_id'
  AND (s.not_after IS NULL OR s.not_after>now())
  AND (p_aal IS NULL OR (s.aal::text=p_aal AND auth.jwt()->>'aal'=p_aal))
 ),false);
$$;
REVOKE ALL ON FUNCTION app_private.v56_live_session(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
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

CREATE OR REPLACE FUNCTION public.can_view_complaint_evidence(p_complaint_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT coalesce(auth.uid() IS NOT NULL AND EXISTS(
  SELECT 1 FROM public.complaints c WHERE c.id=p_complaint_id AND (
   public.is_main_admin(auth.uid()) OR EXISTS(
    SELECT 1 FROM public.department_memberships m JOIN public.departments d ON d.id=m.department_id
    WHERE m.user_id=auth.uid() AND m.status='active' AND d.is_active
    AND (m.department_id=c.assigned_department_id OR m.department_id=ANY(coalesce(c.assigned_department_ids,ARRAY[]::text[])))
    AND ((m.staff_role='head' AND public.v16_staff_operational_access(auth.uid(),m.department_id,'head')) OR
      (m.staff_role='officer' AND public.v16_staff_operational_access(auth.uid(),m.department_id,'officer') AND EXISTS(
        SELECT 1 FROM public.department_work_orders o JOIN public.department_work_order_reports r ON r.order_id=o.id
        WHERE r.complaint_id=c.id AND o.department_id=m.department_id AND o.officer_id=auth.uid()
      )))
   )
  )
 ),false);
$function$;

CREATE OR REPLACE FUNCTION public.v1318_resolution_ready(p_complaint uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_case public.complaints%ROWTYPE; v_department text;
  v_order uuid; v_proof uuid; v_reviewed timestamptz;
BEGIN
  IF auth.uid() IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' THEN RETURN false; END IF;
  SELECT * INTO v_case FROM public.complaints WHERE id=p_complaint;
  IF v_case.id IS NULL OR v_case.assigned_department_id IS NULL
    OR NOT public.v1318_is_department_head(v_case.assigned_department_id) OR v_case.status NOT IN ('in_progress','partly_resolved') OR cardinality(app_private.v55_required_departments(p_complaint))=0 THEN RETURN false; END IF;
  FOREACH v_department IN ARRAY app_private.v55_required_departments(v_case.id) LOOP
    SELECT o.id,e.id,o.reviewed_at INTO v_order,v_proof,v_reviewed
      FROM public.department_work_order_reports r
      JOIN public.department_work_orders o ON o.id=r.order_id AND o.department_id=v_department
        AND o.status='verified'
      JOIN public.department_work_evidence e ON e.order_id=o.id AND e.decision='approved'
      WHERE r.complaint_id=p_complaint
      ORDER BY e.submitted_at DESC,e.id LIMIT 1;
    IF v_order IS NULL OR v_proof IS NULL OR v_reviewed IS NULL THEN RETURN false; END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.department_work_feedback f WHERE f.evidence_id=v_proof
        AND f.complaint_id=p_complaint AND f.verdict='confirmed'
    ) AND NOT (
      v_reviewed<=now()-interval '72 hours' AND EXISTS (
        SELECT 1 FROM public.department_work_closure_reviews w
        WHERE w.complaint_id=p_complaint AND w.actor_id=auth.uid()
          AND w.recorded_at>=v_reviewed AND length(trim(w.reason))>=20
      )
    ) THEN RETURN false; END IF;
    v_order:=NULL; v_proof:=NULL; v_reviewed:=NULL;
  END LOOP;
  RETURN true;
END;
$function$;

ALTER POLICY "v1318_staff_case_read" ON public.complaints USING ((EXISTS ( SELECT 1
   FROM (department_memberships m
     JOIN departments d ON ((d.id = m.department_id)))
  WHERE ((m.user_id = auth.uid()) AND (m.status = 'active'::text) AND d.is_active AND (((m.staff_role = 'head'::text) AND public.v16_staff_operational_access(auth.uid(),m.department_id,'head') AND ((m.department_id = complaints.assigned_department_id) OR (m.department_id = ANY (COALESCE(complaints.assigned_department_ids, ARRAY[]::text[]))) OR ((m.department_id = 'kmc'::text) AND (complaints.status = 'under_review'::text)))) OR ((m.staff_role = 'officer'::text) AND v16_staff_operational_access(auth.uid(), m.department_id, 'officer'::text) AND (EXISTS ( SELECT 1
           FROM (department_work_orders o
             JOIN department_work_order_reports r ON ((r.order_id = o.id)))
          WHERE ((r.complaint_id = complaints.id) AND (o.officer_id = auth.uid()) AND (o.department_id = m.department_id))))))))));
ALTER POLICY "staff_select_assigned_issues" ON public.complaint_issues USING ((is_main_admin(auth.uid()) OR ((EXISTS ( SELECT 1
   FROM (department_memberships m
     JOIN departments d ON ((d.id = m.department_id)))
  WHERE ((m.user_id = auth.uid()) AND (m.department_id = complaint_issues.department_id) AND (m.status = 'active'::text) AND d.is_active AND (((m.staff_role = 'head'::text) AND public.v16_staff_operational_access(auth.uid(),m.department_id,'head')) OR ((m.staff_role = 'officer'::text) AND v16_staff_operational_access(auth.uid(), m.department_id, 'officer'::text)))))) AND (EXISTS ( SELECT 1
   FROM complaints c
  WHERE (c.id = complaint_issues.complaint_id))))));

-- No new reversible officer passwords. Compatibility return value means the issuance
-- endpoint continues to return the freshly generated key exactly once.
CREATE OR REPLACE FUNCTION public.v36_store_issued_officer_key(p_department text,p_target uuid,p_key text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service authorization required.' USING ERRCODE='42501'; END IF;
 RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.v36_store_issued_officer_key(text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v36_store_issued_officer_key(text,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.v36_show_staff_credentials(p_department text,p_target uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE mid uuid; uname text; emp text; official_email text;
BEGIN
 PERFORM app_private.v31_require_actor(p_department,'head',true);
 mid:=app_private.v31_target(p_department,p_target);
 SELECT m.staff_username,m.employee_id INTO uname,emp FROM public.department_memberships m WHERE m.id=mid;
 SELECT u.email INTO official_email FROM auth.users u WHERE u.id=p_target;
 INSERT INTO app_private.v31_officer_audit(actor_id,membership_id,department_id,action)
 VALUES(auth.uid(),mid,p_department,'staff_credentials_viewed');
 RETURN jsonb_build_object('success',true,'staffUsername',uname,'employeeId',emp,'officialEmail',official_email,'available',false);
END $$;
REVOKE ALL ON FUNCTION public.v36_show_staff_credentials(text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.v36_show_staff_credentials(text,uuid) TO authenticated;

-- Delete only escrow copies, not auth.users passwords, officer identities, or records.
DO $$
DECLARE member uuid;
BEGIN
 FOR member IN SELECT membership_id FROM app_private.v31_officer_key_escrow ORDER BY membership_id LOOP
  PERFORM app_private.v31_drop_key(member);
 END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public.v31_reveal_officer_key(text,uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Public description is a compatibility alias of the sanitized narrative. Original text
-- remains in complaint_citizen_private, with its existing owner-only policy.
ALTER TABLE public.complaints ADD CONSTRAINT v56_public_description_is_sanitized
 CHECK (is_demonstration IS TRUE OR (sanitized_description IS NOT NULL AND description IS NOT DISTINCT FROM sanitized_description)) NOT VALID;
ALTER TABLE public.complaints VALIDATE CONSTRAINT v56_public_description_is_sanitized;
