-- Read-only own-account HOD projection: existing table grants/RLS still apply.
CREATE OR REPLACE FUNCTION public.v59_head_session_projection(p_department text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); assurance text:=auth.jwt()->>'aal'; result jsonb;
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'authenticated' OR actor IS NULL
   OR assurance IS NULL OR assurance NOT IN ('aal1','aal2')
   OR p_department IS NULL OR NOT public.v56_session_active() THEN RETURN NULL; END IF;
 -- Pending AAL1 can only use explicit MFA operations. AAL2 requires the
 -- original operational guard, including live AAL2 and active department.
 IF assurance='aal2' AND public.v16_staff_operational_access(actor,p_department,'head') IS DISTINCT FROM true THEN RETURN NULL; END IF;
 BEGIN
  SELECT jsonb_build_object('id',p.id,'department',m.department_id,'role',m.staff_role,
    'aal',assurance,'full_name',p.full_name,'staff_username',m.staff_username,
    'must_change_password',m.must_change_password)
  INTO STRICT result
  FROM public.profiles p JOIN public.department_memberships m ON m.user_id=p.id
  WHERE p.id=actor AND p.role='department_staff' AND m.department_id=p_department
    AND m.staff_role='head' AND m.status='active';
 EXCEPTION WHEN no_data_found OR too_many_rows THEN RETURN NULL;
 END;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.v59_head_session_projection(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v59_head_session_projection(text) TO authenticated;
