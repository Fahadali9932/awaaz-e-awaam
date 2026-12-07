-- Disposable PostgreSQL fixture extensions after V37, never execute against production.
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS citizen_id uuid;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS guest_tracking_hash text;
ALTER TABLE public.complaint_timeline_events ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name text;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS anchor_complaint_id uuid;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS assigned_at timestamptz DEFAULT now();
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS due_at timestamptz DEFAULT now()+interval '72 hours';
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS started_at timestamptz;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS effective_deadline_at timestamptz;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS assigned_duration_hours integer DEFAULT 72;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS rejection_reason text;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS rejected_by uuid;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS rejected_at timestamptz;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS review_note text;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS extension_requested_due_at timestamptz;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS extension_reason text;
ALTER TABLE public.department_work_order_reports ADD COLUMN IF NOT EXISTS department_id text;
ALTER TABLE public.complaint_audit_logs ADD COLUMN IF NOT EXISTS details jsonb;
CREATE TABLE IF NOT EXISTS public.department_work_evidence(order_id uuid,decision text);
CREATE TABLE IF NOT EXISTS public.staff_notifications(user_id uuid,department_id text,title text,message text,notification_type text);
CREATE TABLE IF NOT EXISTS public.officer_ranking_events(officer_id uuid,order_id uuid,department_id text,event_type text,points_delta integer,notes text,UNIQUE(order_id,event_type));
UPDATE public.department_memberships SET status='active',must_change_password=false,credential_reset_at=NULL,requires_officer_onboarding=false WHERE staff_role='officer';
UPDATE public.profiles SET role='citizen' WHERE id='00000000-0000-4000-8000-000000000005';
UPDATE auth.sessions SET not_after=now()+interval '1 hour',aal='aal2';
INSERT INTO public.departments(id,is_active,name) VALUES('sswmb',true,'Solid waste') ON CONFLICT DO NOTHING;
INSERT INTO public.complaints(id,reference_number,status,assigned_department_id,assigned_department_ids,sanitized_description,is_demonstration,citizen_id) VALUES
('38000000-0000-4000-8000-000000000001','TEST-38-01','under_review',NULL,'{}','Road and water issue',false,'00000000-0000-4000-8000-000000000005'),
('38000000-0000-4000-8000-000000000002','TEST-38-02','under_review',NULL,'{}','Complaint pending privacy review.',false,'00000000-0000-4000-8000-000000000005'),
('38000000-0000-4000-8000-000000000003','TEST-38-03','assigned','kmc',ARRAY['kmc'],'Damaged road',false,'00000000-0000-4000-8000-000000000005'),
('38000000-0000-4000-8000-000000000004','TEST-38-04','assigned','kmc',ARRAY['kmc'],'Blocked road',false,'00000000-0000-4000-8000-000000000005');
INSERT INTO public.complaint_issues(complaint_id,department_id,status,issue_type) VALUES
('38000000-0000-4000-8000-000000000003','kmc','assigned','road'),
('38000000-0000-4000-8000-000000000004','kmc','assigned','road');
UPDATE public.complaints SET guest_tracking_hash=repeat('a',64) WHERE id='38000000-0000-4000-8000-000000000003';
UPDATE public.complaints SET guest_tracking_hash=repeat('b',64) WHERE id='38000000-0000-4000-8000-000000000002';
-- MIGRATION_INSERT
DO $$
DECLARE head uuid:='00000000-0000-4000-8000-000000000001'; officer uuid:='00000000-0000-4000-8000-000000000002';
 other_head uuid:='00000000-0000-4000-8000-000000000004'; citizen uuid:='00000000-0000-4000-8000-000000000005';
 routing uuid:='38000000-0000-4000-8000-000000000001'; privacy_case uuid:='38000000-0000-4000-8000-000000000002';
 overdue_case uuid:='38000000-0000-4000-8000-000000000003'; timely_case uuid:='38000000-0000-4000-8000-000000000004';
 order1 uuid:='39000000-0000-4000-8000-000000000001'; order2 uuid:='39000000-0000-4000-8000-000000000002';
 flag uuid; result jsonb;
BEGIN
 IF has_function_privilege('anon','public.v38_hod_routing_queue(integer)','execute')
 OR has_function_privilege('anon','public.v39_report_overdue_officer(uuid,uuid,integer,text)','execute')
 OR has_table_privilege('authenticated','app_private.v40_false_complaint_flags','select') THEN RAISE EXCEPTION 'Unsafe grant'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(other_head,true),true);
 BEGIN PERFORM public.v38_hod_routing_queue(); RAISE EXCEPTION 'Cross-department queue allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 result:=public.v38_hod_routing_queue();
 IF NOT (result::text LIKE '%TEST-38-01%') OR result::text LIKE '%TEST-38-02%' THEN RAISE EXCEPTION 'Routing queue privacy failure'; END IF;
 BEGIN PERFORM public.v38_hod_route_complaint(privacy_case,ARRAY['kmc']); RAISE EXCEPTION 'Privacy bypass'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='Privacy bypass' THEN RAISE; END IF; END;
 PERFORM public.v38_hod_route_complaint(routing,ARRAY['kmc','kwsc']);
 PERFORM public.v38_hod_transfer_complaint(routing,'kmc','sswmb','Wrong department assigned');
 IF NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=routing AND assigned_department_ids @> ARRAY['sswmb','kwsc'] AND cardinality(assigned_department_ids)=2) THEN RAISE EXCEPTION 'Dual department transfer lost scope'; END IF;
 INSERT INTO public.department_work_orders(id,department_id,officer_id,anchor_complaint_id,status,assigned_at,due_at) VALUES
 (order1,'kmc',officer,overdue_case,'assigned',now()-interval '4 days',now()-interval '49 hours'),
 (order2,'kmc',officer,timely_case,'assigned',now(),now()+interval '24 hours');
 INSERT INTO public.department_work_order_reports(order_id,complaint_id,department_id) VALUES(order1,overdue_case,'kmc'),(order2,timely_case,'kmc');
 result:=public.get_guest_complaint_status(repeat('a',64));
 IF result#>>'{public_work,0,status}' IS DISTINCT FROM 'in_progress' OR result::text LIKE '%'||officer::text||'%' OR result::text LIKE '%'||order1::text||'%' THEN RAISE EXCEPTION 'Guest work projection exposed private IDs or omitted deadline'; END IF;
 result:=public.get_guest_complaint_status(repeat('b',64));
 IF result->>'public_status' IS DISTINCT FROM 'submitted' OR result::text LIKE '%privacy review%' THEN RAISE EXCEPTION 'Guest tracking exposed internal hold'; END IF;
 IF EXISTS(SELECT 1 FROM public.department_work_orders WHERE id IN (order1,order2) AND (status<>'in_progress' OR started_at IS DISTINCT FROM assigned_at OR effective_deadline_at IS DISTINCT FROM due_at)) THEN RAISE EXCEPTION 'Assignment timer incorrect'; END IF;
 BEGIN PERFORM public.v38_hod_transfer_complaint(overdue_case,'kmc','sswmb','Transfer after dispatch'); RAISE EXCEPTION 'Dispatched transfer allowed'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='Dispatched transfer allowed' THEN RAISE; END IF; END;
 PERFORM public.v40_set_officer_area('kmc',officer,'District East');
 IF public.v40_hod_officer_areas('kmc')::text NOT LIKE '%District East%' THEN RAISE EXCEPTION 'Service area missing'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(other_head,true),true);
 BEGIN PERFORM public.v40_set_officer_area('kmc',officer,'Other area'); RAISE EXCEPTION 'Cross-department area write'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.v39_citizen_work_status(overdue_case); RAISE EXCEPTION 'Other user accessed owner work status'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(citizen,true),true);
 IF public.v39_citizen_work_status(overdue_case)#>>'{0,canReport}' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION '48-hour rule failed'; END IF;
 BEGIN PERFORM public.v39_report_overdue_officer(timely_case,order2,1,'Test premature report'); RAISE EXCEPTION 'Early report accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='Early report accepted' THEN RAISE; END IF; END;
 PERFORM public.v39_report_overdue_officer(overdue_case,order1,1,'Work still incomplete');
 PERFORM public.v39_report_overdue_officer(overdue_case,order1,1,'Repeated report');
 IF (SELECT count(*) FROM app_private.v39_overdue_reports WHERE order_id=order1)<>1 OR (SELECT coalesce(sum(points_delta),0) FROM public.officer_ranking_events WHERE order_id=order1)<>-10 THEN RAISE EXCEPTION 'Duplicate or incorrect penalty'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(officer,true),true);
 PERFORM public.v40_flag_false_complaint(order2,'wrong_location','Location has no reported issue');
 SELECT id INTO flag FROM app_private.v40_false_complaint_flags WHERE order_id=order2 AND status='pending';
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 PERFORM public.v40_decide_false_flag(flag,'kmc',false,'Continue physical inspection');
 IF NOT EXISTS(SELECT 1 FROM public.department_work_orders WHERE id=order2 AND status='in_progress') THEN RAISE EXCEPTION 'Decline stopped work'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(officer,true),true);
 PERFORM public.v40_flag_false_complaint(order2,'no_issue_found','Inspection confirms no issue');
 SELECT id INTO flag FROM app_private.v40_false_complaint_flags WHERE order_id=order2 AND status='pending';
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 PERFORM public.v40_decide_false_flag(flag,'kmc',true,'Verified no issue at the site');
 IF NOT EXISTS(SELECT 1 FROM public.department_work_orders WHERE id=order2 AND status='rejected')
 OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=timely_case AND status='rejected') THEN RAISE EXCEPTION 'Flag approval did not close the case'; END IF;
END $$;


-- Shared and already-dispatched complaint lifecycle.
DO $$
DECLARE head uuid:='00000000-0000-4000-8000-000000000001'; officer uuid:='00000000-0000-4000-8000-000000000002'; other_head uuid:='00000000-0000-4000-8000-000000000004';
 a uuid:='42000000-0000-4000-8000-000000000001'; b uuid:='42000000-0000-4000-8000-000000000002'; c uuid:='42000000-0000-4000-8000-000000000003';
 w uuid:='42000000-0000-4000-8000-000000000004'; f uuid;
BEGIN
 INSERT INTO public.complaints(id,reference_number,status,assigned_department_id,assigned_department_ids,sanitized_description,is_demonstration) VALUES
 (a,'TEST-42-A','in_progress','kmc',ARRAY['kmc'],'Road hole A',false),(b,'TEST-42-B','in_progress','kmc',ARRAY['kmc'],'Road hole B',false),(c,'TEST-42-C','in_progress','kmc',ARRAY['kmc'],'Road hole C',false);
 INSERT INTO public.complaint_issues(complaint_id,department_id,status,issue_type) VALUES(a,'kmc','in_progress','road'),(b,'kmc','in_progress','road'),(c,'kmc','in_progress','road');
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 INSERT INTO public.department_work_orders(id,department_id,officer_id,anchor_complaint_id,status,assigned_at,due_at) VALUES(w,'kmc',officer,a,'assigned',now(),now()+interval '24 hours');
 INSERT INTO public.department_work_order_reports(order_id,complaint_id,department_id) VALUES(w,a,'kmc'),(w,b,'kmc'),(w,c,'kmc');
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(other_head,true),true);
 BEGIN PERFORM public.v42_hod_transfer_complaint(a,'kmc','sswmb','Wrong department'); RAISE EXCEPTION 'Cross department transfer allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 INSERT INTO public.department_work_evidence VALUES(w,'pending');
 BEGIN PERFORM public.v42_hod_transfer_complaint(a,'kmc','sswmb','Wrong department'); RAISE EXCEPTION 'Pending evidence transfer allowed'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='Pending evidence transfer allowed' THEN RAISE; END IF; END;
 DELETE FROM public.department_work_evidence WHERE order_id=w;
 PERFORM public.v42_hod_transfer_complaint(a,'kmc','sswmb','Wrong department');
 IF NOT EXISTS(SELECT 1 FROM public.department_work_orders WHERE id=w AND anchor_complaint_id=b AND status='in_progress')
 OR (SELECT count(*) FROM public.department_work_order_reports WHERE order_id=w)<>2
 OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=a AND assigned_department_id='sswmb' AND status='assigned') THEN RAISE EXCEPTION 'Shared transfer corrupted scope'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(officer,true),true);
 IF jsonb_array_length(public.v42_officer_flag_targets(w))<>2 THEN RAISE EXCEPTION 'Incorrect flag target projection'; END IF;
 PERFORM public.v42_flag_report(w,b,'wrong_location','Site location is incorrect');
 PERFORM public.v42_flag_report(w,c,'no_issue_found','No issue at reported site');
 SELECT id INTO f FROM app_private.v40_false_complaint_flags WHERE order_id=w AND complaint_id=b AND status='pending';
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 PERFORM public.v40_decide_false_flag(f,'kmc',true,'Confirmed wrong location');
 IF NOT EXISTS(SELECT 1 FROM public.department_work_orders WHERE id=w AND anchor_complaint_id=c AND status='in_progress')
 OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=b AND status='rejected')
 OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=c AND status='in_progress') THEN RAISE EXCEPTION 'Shared flag corrupted remaining work'; END IF;
 SELECT id INTO f FROM app_private.v40_false_complaint_flags WHERE order_id=w AND complaint_id=c AND status='pending';
 PERFORM public.v40_decide_false_flag(f,'kmc',false,'Work must continue');
 IF NOT EXISTS(SELECT 1 FROM public.department_work_orders WHERE id=w AND status='in_progress') THEN RAISE EXCEPTION 'Declined flag incorrectly closed order'; END IF;
 PERFORM public.v42_hod_transfer_complaint(c,'kmc','kwsc','Confirmed wrong routing');
 IF NOT EXISTS(SELECT 1 FROM public.department_work_orders WHERE id=w AND status='rejected')
 OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=c AND assigned_department_id='kwsc' AND status='assigned')
 OR (SELECT count(*) FROM app_private.v42_released_work_scopes WHERE order_id=w)<>3 THEN RAISE EXCEPTION 'Final scope transfer or history failed'; END IF;
END $$;


-- Exercise the real production guard, not just a minimal fixture without a status trigger.
DROP TRIGGER IF EXISTS v1318_guard_complaint_status ON public.complaints;
CREATE TRIGGER v1318_guard_complaint_status BEFORE UPDATE ON public.complaints
FOR EACH ROW EXECUTE FUNCTION public.v1318_staff_update_guard();
DO $$
DECLARE head uuid:='00000000-0000-4000-8000-000000000001'; other_head uuid:='00000000-0000-4000-8000-000000000004';
 candidate uuid:='43000000-0000-4000-8000-000000000001'; unrelated uuid:='43000000-0000-4000-8000-000000000002';
BEGIN
 INSERT INTO public.complaints(id,reference_number,status,assigned_department_id,assigned_department_ids,predicted_department_id,sanitized_description,is_demonstration) VALUES
 (candidate,'TEST-43-WATER','under_review',NULL,'{}','kwsc','Water pipe leakage',false),
 (unrelated,'TEST-43-ROAD','under_review',NULL,'{}','kmc','Road maintenance',false);
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(other_head,true),true);
 IF public.v43_hod_routing_queue('kwsc',0)::text NOT LIKE '%TEST-43-WATER%'
 OR public.v43_hod_routing_queue('kwsc',0)::text LIKE '%TEST-43-ROAD%'
 THEN RAISE EXCEPTION 'Candidate-scoped queue leaked or omitted complaints'; END IF;
 BEGIN
  UPDATE public.complaints SET status='assigned',assigned_department_id='kwsc',assigned_department_ids=ARRAY['kwsc'] WHERE id=candidate;
  RAISE EXCEPTION 'Unapproved direct initial routing passed the production guard';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.v43_hod_route_complaint('kwsc',unrelated,ARRAY['kwsc']);
  RAISE EXCEPTION 'Unrelated candidate routing allowed';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='Unrelated candidate routing allowed' THEN RAISE; END IF; END;
 PERFORM public.v43_hod_route_complaint('kwsc',candidate,ARRAY['kwsc']);
 IF NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=candidate AND status='assigned' AND assigned_department_id='kwsc')
 OR EXISTS(SELECT 1 FROM app_private.v43_route_authorizations) THEN RAISE EXCEPTION 'Authorized initial routing failed or authorization was not consumed'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 PERFORM public.v43_hod_route_complaint('kmc',unrelated,ARRAY['kmc']);
END $$;
