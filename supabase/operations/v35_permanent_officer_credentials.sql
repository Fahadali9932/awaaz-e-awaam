-- Only officer sessions may use password-only authentication. HOD/admin AAL2 is unchanged.
CREATE OR REPLACE FUNCTION public.v16_staff_operational_access(p_user uuid,p_department text,p_required_role text DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(p_user IS NOT NULL AND p_user=auth.uid() AND (
  (auth.jwt()->>'aal'='aal2' AND p_required_role IS DISTINCT FROM 'officer' AND public.is_main_admin(p_user))
  OR EXISTS (
   SELECT 1 FROM public.department_memberships m JOIN public.departments d ON d.id=m.department_id
   WHERE m.user_id=p_user AND m.department_id=p_department AND m.status='active' AND d.is_active
   AND (p_required_role IS NULL OR m.staff_role=p_required_role)
   AND (
    (m.staff_role='head' AND auth.jwt()->>'aal'='aal2')
    OR (m.staff_role='officer' AND NOT m.must_change_password
      AND auth.jwt()->>'aal' IN ('aal1','aal2')
      AND EXISTS (SELECT 1 FROM auth.sessions s WHERE s.user_id=p_user
        AND s.id::text=auth.jwt()->>'session_id'
        AND (s.not_after IS NULL OR s.not_after>now())
        AND (m.credential_reset_at IS NULL OR s.created_at>=m.credential_reset_at)))
   )
  )
 ),false);
$$;
REVOKE ALL ON FUNCTION public.v16_staff_operational_access(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.v16_staff_operational_access(uuid,text,text) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.v1318_can_view_order(p_order uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (SELECT 1 FROM public.department_work_orders o WHERE o.id=p_order
  AND auth.uid() IS NOT NULL AND (
    public.v1318_is_department_head(o.department_id)
    OR (o.officer_id=auth.uid() AND public.v16_staff_operational_access(auth.uid(),o.department_id,'officer'))
  ));
$$;

CREATE OR REPLACE FUNCTION public.can_view_complaint_evidence(p_complaint_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(auth.uid() IS NOT NULL AND EXISTS(
  SELECT 1 FROM public.complaints c WHERE c.id=p_complaint_id AND (
   public.is_main_admin(auth.uid()) OR EXISTS(
    SELECT 1 FROM public.department_memberships m JOIN public.departments d ON d.id=m.department_id
    WHERE m.user_id=auth.uid() AND m.status='active' AND d.is_active
    AND (m.department_id=c.assigned_department_id OR m.department_id=ANY(coalesce(c.assigned_department_ids,ARRAY[]::text[])))
    AND ((m.staff_role='head' AND auth.jwt()->>'aal'='aal2') OR
      (m.staff_role='officer' AND public.v16_staff_operational_access(auth.uid(),m.department_id,'officer') AND EXISTS(
        SELECT 1 FROM public.department_work_orders o JOIN public.department_work_order_reports r ON r.order_id=o.id
        WHERE r.complaint_id=c.id AND o.department_id=m.department_id AND o.officer_id=auth.uid()
      )))
   )
  )
 ),false);
$$;

ALTER POLICY v1318_staff_case_read ON public.complaints USING (
 EXISTS (SELECT 1 FROM public.department_memberships m JOIN public.departments d ON d.id=m.department_id
 WHERE m.user_id=auth.uid() AND m.status='active' AND d.is_active AND (
  (m.staff_role='head' AND auth.jwt()->>'aal'='aal2' AND
   (m.department_id=complaints.assigned_department_id OR m.department_id=ANY(coalesce(complaints.assigned_department_ids,ARRAY[]::text[]))
    OR (m.department_id='kmc' AND complaints.status='under_review')))
  OR (m.staff_role='officer' AND public.v16_staff_operational_access(auth.uid(),m.department_id,'officer') AND EXISTS(
   SELECT 1 FROM public.department_work_orders o JOIN public.department_work_order_reports r ON r.order_id=o.id
   WHERE r.complaint_id=complaints.id AND o.officer_id=auth.uid() AND o.department_id=m.department_id))
 ))
);
ALTER POLICY staff_select_assigned_issues ON public.complaint_issues USING (
 public.is_main_admin(auth.uid()) OR (
  EXISTS (SELECT 1 FROM public.department_memberships m JOIN public.departments d ON d.id=m.department_id
   WHERE m.user_id=auth.uid() AND m.department_id=complaint_issues.department_id AND m.status='active' AND d.is_active
   AND ((m.staff_role='head' AND auth.jwt()->>'aal'='aal2') OR
    (m.staff_role='officer' AND public.v16_staff_operational_access(auth.uid(),m.department_id,'officer'))))
  AND EXISTS(SELECT 1 FROM public.complaints c WHERE c.id=complaint_issues.complaint_id)
 )
);

-- Preserve account UUIDs, password hashes, membership status, profiles and work history.
UPDATE public.department_memberships SET must_change_password=false,requires_officer_onboarding=false,updated_at=now()
WHERE staff_role='officer' AND status IN ('active','suspended') AND (must_change_password OR requires_officer_onboarding);

-- Retire unused temporary-key escrow. Never make permanent passwords retrievable.
DO $$ DECLARE mid uuid; BEGIN
 FOR mid IN SELECT membership_id FROM app_private.v31_officer_key_escrow LOOP
  PERFORM app_private.v31_drop_key(mid);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.v31_reveal_officer_key(text,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.v31_store_officer_key(text,uuid,text,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
