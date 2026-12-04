-- Disposable PostgreSQL fixture only. The V31/V32 fixtures have already run.
ALTER TABLE public.department_memberships ADD COLUMN credential_reset_at timestamptz;
ALTER TABLE public.department_memberships ADD COLUMN requires_officer_onboarding boolean NOT NULL DEFAULT true;
UPDATE public.department_memberships SET status='active',must_change_password=true WHERE staff_role='officer';
CREATE TABLE public.complaints(id uuid PRIMARY KEY, assigned_department_id text, assigned_department_ids text[], status text);
CREATE TABLE public.complaint_issues(complaint_id uuid,department_id text);
CREATE TABLE public.department_work_order_reports(order_id uuid,complaint_id uuid);
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_issues ENABLE ROW LEVEL SECURITY;
CREATE POLICY v1318_staff_case_read ON public.complaints USING(false);
CREATE POLICY staff_select_assigned_issues ON public.complaint_issues USING(false);
CREATE FUNCTION public.is_main_admin(p_user_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT p_user_id=auth.uid() AND auth.jwt()->>'aal'='aal2' AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_user_id AND p.role='main_admin')
$$;
CREATE FUNCTION public.v1318_is_department_head(p_department text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT auth.jwt()->>'aal'='aal2' AND EXISTS(SELECT 1 FROM public.department_memberships m WHERE m.user_id=auth.uid() AND m.department_id=p_department AND m.staff_role='head' AND m.status='active')
$$;
INSERT INTO public.department_work_orders(id,officer_id,department_id,status) VALUES
 ('30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','kmc','assigned'),
 ('30000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','kwsc','assigned');
INSERT INTO public.complaints VALUES ('40000000-0000-4000-8000-000000000001','kmc',ARRAY['kmc'],'in_progress'),('40000000-0000-4000-8000-000000000002','kwsc',ARRAY['kwsc'],'in_progress');
INSERT INTO public.department_work_order_reports VALUES ('30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001'),('30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002');
-- MIGRATION_INSERT
DO $$
DECLARE officer uuid:='00000000-0000-4000-8000-000000000002'; head uuid:='00000000-0000-4000-8000-000000000001';
BEGIN
 IF EXISTS(SELECT 1 FROM public.department_memberships WHERE staff_role='officer' AND (must_change_password OR requires_officer_onboarding)) THEN RAISE EXCEPTION 'Forced onboarding remains'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(officer,true,'aal1'),true);
 IF NOT public.v16_staff_operational_access(officer,'kmc','officer') THEN RAISE EXCEPTION 'Password-only officer denied'; END IF;
 IF public.v16_staff_operational_access(officer,'kmc','head') OR public.v16_staff_operational_access(officer,'kwsc','officer') THEN RAISE EXCEPTION 'Officer privilege escalation'; END IF;
 IF NOT public.v1318_can_view_order('30000000-0000-4000-8000-000000000001') OR public.v1318_can_view_order('30000000-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'Officer order scope invalid'; END IF;
 IF NOT public.can_view_complaint_evidence('40000000-0000-4000-8000-000000000001') OR public.can_view_complaint_evidence('40000000-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'Complaint evidence scope invalid'; END IF;
 UPDATE public.department_memberships SET credential_reset_at=now() WHERE user_id=officer;
 IF public.v16_staff_operational_access(officer,'kmc','officer') THEN RAISE EXCEPTION 'Old session survived key reset'; END IF;
 UPDATE auth.sessions SET created_at=now()+interval '1 second' WHERE user_id=officer;
 IF NOT public.v16_staff_operational_access(officer,'kmc','officer') THEN RAISE EXCEPTION 'New session denied'; END IF;
 UPDATE public.department_memberships SET status='suspended' WHERE user_id=officer;
 IF public.v16_staff_operational_access(officer,'kmc','officer') THEN RAISE EXCEPTION 'Suspended officer allowed'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true,'aal1'),true);
 IF public.v16_staff_operational_access(head,'kmc','head') OR public.v1318_can_view_order('30000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Head MFA bypass'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true,'aal2'),true);
 IF NOT public.v16_staff_operational_access(head,'kmc','head') OR NOT public.v1318_can_view_order('30000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Head AAL2 denied'; END IF;
 IF has_function_privilege('authenticated','public.v31_reveal_officer_key(text,uuid)','execute') THEN RAISE EXCEPTION 'Old credential reveal accessible'; END IF;
END $$;
