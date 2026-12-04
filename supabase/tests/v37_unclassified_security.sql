-- Isolated fixture only. The disposable database already has V31-V36 staff test data.
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS reference_number text;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS is_demonstration boolean DEFAULT false;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS has_hazard boolean DEFAULT false;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS sanitized_description text;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS predicted_department_id text;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS prediction_confidence numeric;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS redaction_flags jsonb DEFAULT '{}';
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS redaction_needs_review boolean DEFAULT true;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS is_multilabel boolean DEFAULT false;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS is_reviewed_by_admin boolean DEFAULT false;
ALTER TABLE public.departments ADD COLUMN IF NOT EXISTS name text DEFAULT 'Test department';
CREATE TABLE IF NOT EXISTS public.ai_classification_reviews(complaint_id uuid,status text);
ALTER TABLE public.complaint_issues ADD COLUMN IF NOT EXISTS issue_type text;
ALTER TABLE public.complaint_issues ADD COLUMN IF NOT EXISTS evidence_span text;
ALTER TABLE public.complaint_issues ADD COLUMN IF NOT EXISTS confidence numeric;
ALTER TABLE public.complaint_issues ADD COLUMN IF NOT EXISTS status text;
ALTER TABLE public.complaint_issues ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
CREATE TABLE IF NOT EXISTS public.complaint_timeline_events(complaint_id uuid,status text,title text,title_urdu text,description text,description_urdu text,actor_role text,actor_id uuid);
CREATE TABLE IF NOT EXISTS public.complaint_audit_logs(complaint_id uuid,actor_user_id uuid,action text,previous_state jsonb,new_state jsonb);
CREATE OR REPLACE FUNCTION public.is_main_admin(p_user uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT p_user='00000000-0000-4000-8000-000000000005'::uuid $$;
UPDATE auth.sessions SET aal='aal2',not_after=now()+interval '1 hour' WHERE user_id='00000000-0000-4000-8000-000000000005';
INSERT INTO public.complaints(id,reference_number,status,assigned_department_id,assigned_department_ids,sanitized_description,prediction_confidence,redaction_flags,is_demonstration,has_hazard) VALUES
('37000000-0000-4000-8000-000000000001','TEST-37-01','under_review',null,'{}','Gali mein pani aur kachra. Contact test@example.invalid',0.2,'{"multi_department_routing":{"review_reason":"NO_DEPARTMENT_MET_THRESHOLD","departments":["kmc"]}}',false,false),
('37000000-0000-4000-8000-000000000002','TEST-37-02','under_review',null,'{}','Complaint pending privacy review.',0,'{}',false,true),
('37000000-0000-4000-8000-000000000003','TEST-37-03','under_review',null,'{}','Synthetic demo',0,'{}',true,false);
-- MIGRATION_INSERT
DO $$
DECLARE admin_id uuid:='00000000-0000-4000-8000-000000000005'; target uuid:='37000000-0000-4000-8000-000000000001'; privacy_case uuid:='37000000-0000-4000-8000-000000000002'; data jsonb;
BEGIN
 IF has_function_privilege('anon','public.v37_unclassified_queue(integer)','execute') OR has_table_privilege('authenticated','app_private.v37_routing_decisions','select') THEN RAISE EXCEPTION 'Unauthorized grants'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims('00000000-0000-4000-8000-000000000001',true),true);
 BEGIN PERFORM public.v37_unclassified_queue(); RAISE EXCEPTION 'Head accessed admin queue'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(admin_id,true,'aal1'),true);
 BEGIN PERFORM public.v37_unclassified_queue(); RAISE EXCEPTION 'AAL1 admin accessed queue'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(admin_id,true),true);
 data:=public.v37_unclassified_queue();
 IF (data->>'total')::int<>2 OR data#>>'{items,0,referenceNumber}'<>'TEST-37-02' OR data::text LIKE '%test@example.invalid%' THEN RAISE EXCEPTION 'Queue privacy, priority or filtering failed'; END IF;
 BEGIN PERFORM public.v37_assign_unclassified(privacy_case,ARRAY['kmc']); RAISE EXCEPTION 'Privacy hold bypassed'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='Privacy hold bypassed' THEN RAISE; END IF; END;
 BEGIN PERFORM public.v37_assign_unclassified(target,ARRAY['kmc','kmc']); RAISE EXCEPTION 'Duplicate labels accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='Duplicate labels accepted' THEN RAISE; END IF; END;
 data:=public.v37_assign_unclassified(target,ARRAY['kmc','kwsc']);
 IF data->>'success'<>'true' OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=target AND status='assigned' AND cardinality(assigned_department_ids)=2 AND is_reviewed_by_admin AND NOT redaction_needs_review) THEN RAISE EXCEPTION 'Atomic routing failed'; END IF;
 IF (SELECT count(*) FROM public.complaint_issues WHERE complaint_id=target AND status='assigned')<>2 OR NOT EXISTS(SELECT 1 FROM app_private.v37_routing_decisions WHERE complaint_id=target AND reviewed_by=admin_id AND cardinality(confirmed_departments)=2) THEN RAISE EXCEPTION 'Issue or evaluation ledger missing'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.complaint_timeline_events WHERE complaint_id=target AND status='assigned') OR NOT EXISTS(SELECT 1 FROM public.complaint_audit_logs WHERE complaint_id=target AND action='human_verified_initial_routing') THEN RAISE EXCEPTION 'Timeline or audit missing'; END IF;
 BEGIN PERFORM public.v37_assign_unclassified(target,ARRAY['kmc']); RAISE EXCEPTION 'Duplicate decision accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='Duplicate decision accepted' THEN RAISE; END IF; END;
 data:=public.v37_unclassified_queue();
 IF (data->>'total')::int<>1 OR (data->>'verifiedCount')::int<>1 THEN RAISE EXCEPTION 'Queue not reconciled'; END IF;
END $$;
