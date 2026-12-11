-- Disposable test database only. Existing V31-V43 fixtures have already run.
ALTER TABLE public.complaint_issues ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid();
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS original_due_at timestamptz DEFAULT now()+interval '72 hours';
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS reviewed_by uuid;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS submitted_at timestamptz;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS citizen_dispute_pending boolean DEFAULT false;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS gps_verified boolean DEFAULT false;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS gps_exception_review boolean DEFAULT false;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS location_verification_id uuid;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS extension_requested_at timestamptz;
ALTER TABLE public.department_work_orders ADD COLUMN IF NOT EXISTS extension_decided_at timestamptz;
ALTER TABLE public.department_work_order_reports ADD COLUMN IF NOT EXISTS attached_at timestamptz DEFAULT now();
ALTER TABLE public.department_work_evidence ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid();
ALTER TABLE public.department_work_evidence ADD COLUMN IF NOT EXISTS storage_path text;
ALTER TABLE public.department_work_evidence ADD COLUMN IF NOT EXISTS before_storage_path text;
ALTER TABLE public.department_work_evidence ADD COLUMN IF NOT EXISTS original_distance_m numeric;
ALTER TABLE public.department_work_evidence ADD COLUMN IF NOT EXISTS location_result text DEFAULT 'near';
ALTER TABLE public.department_work_evidence ADD COLUMN IF NOT EXISTS provisional_location_match boolean DEFAULT false;
ALTER TABLE public.department_work_evidence ADD COLUMN IF NOT EXISTS duplicate_warning boolean DEFAULT false;
ALTER TABLE public.department_work_evidence ADD COLUMN IF NOT EXISTS submitted_at timestamptz DEFAULT now();
ALTER TABLE public.department_work_evidence ADD COLUMN IF NOT EXISTS decided_at timestamptz;
ALTER TABLE public.department_work_evidence ADD COLUMN IF NOT EXISTS decided_by uuid;
ALTER TABLE public.department_work_evidence ADD COLUMN IF NOT EXISTS decision_note text;
CREATE TABLE IF NOT EXISTS public.department_work_feedback(evidence_id uuid,order_id uuid,complaint_id uuid,citizen_id uuid,verdict text,note text,UNIQUE(evidence_id,complaint_id));
CREATE TABLE IF NOT EXISTS public.department_work_closure_reviews(complaint_id uuid PRIMARY KEY,actor_id uuid,reason text,recorded_at timestamptz);
CREATE TABLE IF NOT EXISTS public.department_work_events(order_id uuid,actor_id uuid,event_type text,detail text);
CREATE TABLE IF NOT EXISTS public.complaint_citizen_private(complaint_id uuid,citizen_email text,citizen_name text);
CREATE TABLE IF NOT EXISTS public.complaint_notification_outbox(complaint_id uuid,recipient_email text,recipient_name text,event_type text,status text,payload jsonb);
CREATE TABLE IF NOT EXISTS public.work_order_deadline_history(order_id uuid,department_id text,previous_deadline timestamptz,extended_deadline timestamptz,authorized_at timestamptz);
CREATE TABLE IF NOT EXISTS app_private.v42_work_milestones(complaint_id uuid,department_id text,status text,happened_at timestamptz);
-- Exact deployed dependency bodies, copied for the isolated test harness.
CREATE OR REPLACE FUNCTION app_private.v26_update_complaint_status(p_complaint_id uuid, p_new_status text, p_title_en text, p_title_ur text, p_note_en text, p_note_ur text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_caller_id UUID := auth.uid();
    v_complaint public.complaints%ROWTYPE;
    v_citizen_email TEXT;
    v_citizen_name TEXT;
    v_is_staff_active BOOLEAN;
    v_is_admin BOOLEAN;
BEGIN
    IF v_caller_id IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    -- Lock the row so simultaneous staff actions cannot create conflicting
    -- transitions or timeline entries.
    SELECT * INTO v_complaint
    FROM public.complaints
    WHERE id = p_complaint_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Complaint not found: %', p_complaint_id;
    END IF;

    v_is_admin := public.is_main_admin(v_caller_id);

    -- An administrator may operate the workflow; all other callers must have an
    -- active membership in the department to which this complaint is assigned.
    IF NOT v_is_admin THEN
        SELECT EXISTS (
            SELECT 1 FROM public.department_memberships m
            WHERE m.user_id = v_caller_id
              AND m.department_id = v_complaint.assigned_department_id
              AND m.status = 'active'
              AND public.v16_staff_operational_access(v_caller_id,m.department_id,'head')
        ) INTO v_is_staff_active;

        IF NOT v_is_staff_active THEN
            RAISE EXCEPTION 'Unauthorized: You do not have active staff credentials for this department.';
        END IF;

    END IF;

    IF p_new_status = 'resolved' AND public.v1318_resolution_ready(p_complaint_id) IS NOT TRUE THEN RAISE EXCEPTION 'Verified work-order closure requirements not met' USING ERRCODE='42501'; END IF;
    -- Never allow an arbitrary status change, including by an administrator.
    -- Assignment itself is performed by the separately authorized reassignment
    -- workflow; department staff may only perform the operational lifecycle.
    IF (v_complaint.status = 'assigned' AND p_new_status NOT IN ('accepted', 'rejected'))
       OR (v_complaint.status = 'accepted' AND p_new_status NOT IN ('in_progress', 'rejected'))
       OR (v_complaint.status = 'in_progress' AND p_new_status NOT IN ('resolved', 'rejected'))
       OR v_complaint.status IN ('submitted', 'under_review', 'resolved', 'rejected') THEN
        RAISE EXCEPTION 'Invalid status transition: % -> %', v_complaint.status, p_new_status;
    END IF;

    -- Execute status transition
    UPDATE public.complaints
    SET status = p_new_status,
        updated_at = now()
    WHERE id = p_complaint_id;

    -- Record immutable milestone in timeline
    INSERT INTO public.complaint_timeline_events (
        complaint_id,
        status,
        title,
        title_urdu,
        description,
        description_urdu,
        actor_role,
        actor_id
    )
    VALUES (
        p_complaint_id,
        p_new_status,
        p_title_en,
        p_title_ur,
        p_note_en,
        p_note_ur,
        CASE WHEN v_is_admin THEN 'main_admin' ELSE 'department_staff' END,
        v_caller_id
    );

    -- Securely fetch citizen notification contact from private table
    SELECT citizen_email, citizen_name 
    INTO v_citizen_email, v_citizen_name
    FROM public.complaint_citizen_private
    WHERE complaint_id = p_complaint_id;

    -- Queue transactional notification in outbox (Staff caller NEVER sees this email)
    IF v_citizen_email IS NOT NULL AND trim(v_citizen_email) <> '' THEN
        INSERT INTO public.complaint_notification_outbox (
            complaint_id,
            recipient_email,
            recipient_name,
            event_type,
            status,
            payload
        )
        VALUES (
            p_complaint_id,
            trim(v_citizen_email),
            coalesce(v_citizen_name, 'Citizen'),
            'status_updated',
            p_new_status,
            jsonb_build_object(
                'reference_number', v_complaint.reference_number,
                'status', p_new_status,
                'title_en', p_title_en,
                'title_ur', p_title_ur,
                'note_en', p_note_en,
                'note_ur', p_note_ur,
                'department_id', v_complaint.assigned_department_id,
                'timestamp', now()
            )
        );
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'complaint_id', p_complaint_id,
        'old_status', v_complaint.status,
        'new_status', p_new_status
    );
END;
$function$;
CREATE OR REPLACE FUNCTION app_private.v291_approve_resolution(p_order_id uuid, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE o public.department_work_orders%ROWTYPE; on_time boolean;
BEGIN
 SELECT * INTO o FROM public.department_work_orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND OR public.v16_staff_operational_access(auth.uid(),o.department_id,'head') IS NOT TRUE THEN RAISE EXCEPTION 'Authorized department head required' USING ERRCODE='42501'; END IF;
 PERFORM app_private.v291_review_proof(p_order_id,true,coalesce(p_note,''));
 on_time:=coalesce(o.submitted_at<=o.effective_deadline_at,false);
 INSERT INTO public.officer_ranking_events(officer_id,order_id,department_id,event_type,points_delta,notes)
 VALUES(o.officer_id,o.id,o.department_id,CASE WHEN on_time THEN 'on_time_completion' ELSE 'overdue_submission' END,CASE WHEN on_time THEN 10 ELSE -15 END,'Supervisor-approved evidence')
 ON CONFLICT(order_id,event_type) DO NOTHING;
 UPDATE public.complaint_issues i SET status='completed',updated_at=clock_timestamp() FROM public.department_work_order_reports r WHERE r.order_id=o.id AND i.complaint_id=r.complaint_id AND i.department_id=o.department_id AND i.status NOT IN('resolved','rejected','duplicate');
 INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type) VALUES(o.officer_id,o.department_id,'Resolution approved','Supervisor approved your work evidence.','verification');
 RETURN jsonb_build_object('success',true,'onTime',on_time,'status','verified');
END; $function$;
-- MIGRATION_INSERT
DROP TRIGGER IF EXISTS v23_sync_reviewed_order_issues ON public.department_work_orders;
CREATE TRIGGER v23_sync_reviewed_order_issues AFTER UPDATE OF status ON public.department_work_orders FOR EACH ROW EXECUTE FUNCTION public.v23_sync_reviewed_order_issues();
DROP TRIGGER IF EXISTS z_v42_guard_closed_scope ON public.department_work_order_reports;
CREATE TRIGGER z_v42_guard_closed_scope BEFORE INSERT OR UPDATE ON public.department_work_order_reports FOR EACH ROW EXECUTE FUNCTION app_private.v42_guard_closed_scope();
DO $$
DECLARE head uuid:='00000000-0000-4000-8000-000000000001'; secondary uuid:='00000000-0000-4000-8000-000000000004'; citizen uuid:='00000000-0000-4000-8000-000000000005'; officer uuid:='00000000-0000-4000-8000-000000000002'; other_officer uuid:='00000000-0000-4000-8000-000000000003';
 c uuid:='55000000-0000-4000-8000-000000000001'; rejected_case uuid:='55000000-0000-4000-8000-000000000002'; review_case uuid:='55000000-0000-4000-8000-000000000003';
 w1 uuid:='55000000-0000-4000-8000-000000000011'; w2 uuid:='55000000-0000-4000-8000-000000000012'; result jsonb;
BEGIN
 IF has_function_privilege('anon','public.v55_close_complaint(text,uuid,text)','execute') OR has_function_privilege('authenticated','app_private.v55_recompute(uuid)','execute') OR has_function_privilege('anon','public.v55_reject_scope(text,uuid,text)','execute') THEN RAISE EXCEPTION 'V55 unsafe grants'; END IF;
 IF app_private.v55_aggregate_state(2,1,1,false)<>'partly_resolved' OR app_private.v55_aggregate_state(2,2,2,false)<>'in_progress' OR app_private.v55_aggregate_state(2,0,1,false)<>'in_progress' OR app_private.v55_aggregate_state(1,0,0,false)<>'assigned' THEN RAISE EXCEPTION 'Aggregate rule failure'; END IF;
 INSERT INTO public.complaints(id,reference_number,status,assigned_department_id,assigned_department_ids,sanitized_description,is_demonstration,citizen_id) VALUES
 (c,'TEST-55-DUAL','assigned','kmc',ARRAY['kmc','kwsc'],'Road and water issue',false,citizen),
 (rejected_case,'TEST-55-REJECT','assigned','kmc',ARRAY['kmc','kwsc'],'Two service issues',false,citizen),
 (review_case,'TEST-55-REVIEW','under_review',NULL,'{}','Received complaint',false,citizen);
 INSERT INTO public.complaint_issues(complaint_id,department_id,status,issue_type) VALUES
 (c,'kmc','assigned','road'),(c,'kwsc','assigned','water'),(c,'sswmb','rejected','historic'),(c,'kwsc','rejected','retired'),
 (rejected_case,'kmc','assigned','road'),(rejected_case,'kwsc','assigned','water');
 INSERT INTO public.complaint_citizen_private(complaint_id,citizen_email,citizen_name) VALUES(c,'fixture@example.invalid','Fixture citizen');
 INSERT INTO public.complaint_timeline_events(complaint_id,status,title) VALUES(review_case,'under_review','Internal review');
 result:=app_private.v42_citizen_progress(review_case);
 IF result->>'public_status'<>'submitted' OR result::text LIKE '%"status": "under_review"%' THEN RAISE EXCEPTION 'Internal review exposed'; END IF;
 IF app_private.v55_required_departments(c)<>ARRAY['kmc','kwsc'] THEN RAISE EXCEPTION 'Historical scope included'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(secondary,true),true);
 INSERT INTO public.department_work_orders(id,department_id,officer_id,anchor_complaint_id,status,assigned_at,due_at,effective_deadline_at,submitted_at) VALUES(w2,'kwsc',other_officer,c,'in_progress',now(),now()+interval '48 hours',now()+interval '48 hours',now());
 INSERT INTO public.department_work_order_reports(order_id,complaint_id,department_id) VALUES(w2,c,'kwsc');
 PERFORM public.v16_sync_complaint_to_work_order('kwsc',c,'Dispatch','Dispatch','Dispatch','Dispatch');
 IF (SELECT status FROM public.complaints WHERE id=c)<>'in_progress' THEN RAISE EXCEPTION 'Secondary dispatch did not advance complaint'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.complaint_notification_outbox WHERE complaint_id=c AND status='in_progress') THEN RAISE EXCEPTION 'Citizen progress notification was lost'; END IF;
 UPDATE public.department_work_orders SET status='pending_review' WHERE id=w2;
 INSERT INTO public.department_work_evidence(order_id,decision,location_result,duplicate_warning) VALUES(w2,'pending','near',true);
 BEGIN PERFORM public.v55_approve_resolution(w2,''); RAISE EXCEPTION 'Warning bypass'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='Warning bypass' THEN RAISE; END IF; END;
 PERFORM public.v55_approve_resolution(w2,'Supervisor inspected location and approved repair evidence');
 IF (SELECT status FROM public.complaints WHERE id=c)<>'partly_resolved' THEN RAISE EXCEPTION 'Partial state missing'; END IF;
 result:=app_private.v42_citizen_progress(c);
 IF result->>'public_status'<>'partly_resolved' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'public_issues') i WHERE i->>'department_id'='kwsc' AND i->>'status'='completed') THEN RAISE EXCEPTION 'Citizen projection mismatch'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(citizen,true),true);
 PERFORM public.v1318_citizen_feedback(w2,c,'disputed','The reported issue still remains');
 IF NOT EXISTS(SELECT 1 FROM public.department_work_orders WHERE id=w2 AND status='returned' AND effective_deadline_at>now()+interval '47 hours' AND NOT gps_verified) OR (SELECT status FROM public.complaints WHERE id=c)<>'in_progress' THEN RAISE EXCEPTION 'Dispute did not reset deadline or progress'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(secondary,true),true);
 UPDATE public.department_work_orders SET status='pending_review',submitted_at=now() WHERE id=w2;
 INSERT INTO public.department_work_evidence(order_id,decision,location_result,submitted_at) VALUES(w2,'pending','near',clock_timestamp()+interval '1 second');
 PERFORM public.v55_approve_resolution(w2,'');
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(citizen,true),true);
 PERFORM public.v1318_citizen_feedback(w2,c,'confirmed','');
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(secondary,true),true);
 BEGIN PERFORM public.v55_close_complaint('kwsc',c,''); RAISE EXCEPTION 'Secondary closure bypass'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 INSERT INTO public.department_work_orders(id,department_id,officer_id,anchor_complaint_id,status,assigned_at,due_at,effective_deadline_at,submitted_at) VALUES(w1,'kmc',officer,c,'in_progress',now(),now()+interval '48 hours',now()+interval '48 hours',now());
 INSERT INTO public.department_work_order_reports(order_id,complaint_id,department_id) VALUES(w1,c,'kmc');
 PERFORM public.v16_sync_complaint_to_work_order('kmc',c,'Dispatch','Dispatch','Dispatch','Dispatch');
 UPDATE public.department_work_orders SET status='pending_review' WHERE id=w1;
 INSERT INTO public.department_work_evidence(order_id,decision,location_result) VALUES(w1,'pending','near');
 PERFORM public.v55_approve_resolution(w1,'');
 BEGIN PERFORM public.v55_close_complaint('kmc',c,''); RAISE EXCEPTION 'Premature closure'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='Premature closure' THEN RAISE; END IF; END;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(citizen,true),true);
 PERFORM public.v1318_citizen_feedback(w1,c,'confirmed','');
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 result:=public.v55_close_complaint('kmc',c,'');
 IF result->>'success'<>'true' OR (SELECT status FROM public.complaints WHERE id=c)<>'resolved' OR (app_private.v42_citizen_progress(c)->>'public_status')<>'resolved' THEN RAISE EXCEPTION 'Final closure failed'; END IF;
 IF (public.v55_close_complaint('kmc',c,'')->>'alreadyClosed')<>'true' THEN RAISE EXCEPTION 'Closure replay not idempotent'; END IF;
 PERFORM public.v55_reject_scope('kmc',rejected_case,'Department does not have jurisdiction');
 IF NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=rejected_case AND status='assigned' AND assigned_department_id='kwsc') THEN RAISE EXCEPTION 'Scope rejection corrupted the remaining department'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(secondary,true),true);
 PERFORM public.v55_reject_scope('kwsc',rejected_case,'Department reviewed and rejected its scope');
 IF (SELECT status FROM public.complaints WHERE id=rejected_case)<>'rejected' THEN RAISE EXCEPTION 'All-scope rejection did not close complaint'; END IF;
END $$;

-- Shared work: a later dispute must not reopen an already closed citizen report.
DO $$
DECLARE head uuid:='00000000-0000-4000-8000-000000000001'; citizen uuid:='00000000-0000-4000-8000-000000000005'; officer uuid:='00000000-0000-4000-8000-000000000002';
 c1 uuid:='55000000-0000-4000-8000-000000000021'; c2 uuid:='55000000-0000-4000-8000-000000000022'; w uuid:='55000000-0000-4000-8000-000000000023'; proof uuid:='55000000-0000-4000-8000-000000000024'; result jsonb;
BEGIN
 INSERT INTO public.complaints(id,reference_number,status,assigned_department_id,assigned_department_ids,sanitized_description,is_demonstration,citizen_id) VALUES
 (c1,'TEST-55-SHARED-A','in_progress','kmc',ARRAY['kmc'],'Road repair A',false,citizen),
 (c2,'TEST-55-SHARED-B','in_progress','kmc',ARRAY['kmc'],'Road repair B',false,citizen);
 INSERT INTO public.complaint_issues(complaint_id,department_id,status) VALUES(c1,'kmc','in_progress'),(c2,'kmc','in_progress');
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 INSERT INTO public.department_work_orders(id,department_id,officer_id,anchor_complaint_id,status,assigned_at,due_at,effective_deadline_at,submitted_at) VALUES(w,'kmc',officer,c1,'in_progress',now(),now()+interval '48 hours',now()+interval '48 hours',now());
 INSERT INTO public.department_work_order_reports(order_id,complaint_id,department_id) VALUES(w,c1,'kmc'),(w,c2,'kmc');
 UPDATE public.department_work_orders SET status='pending_review' WHERE id=w;
 INSERT INTO public.department_work_evidence(id,order_id,decision,location_result) VALUES(proof,w,'pending','near');
 PERFORM public.v55_approve_resolution(w,'');
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(citizen,true),true);
 PERFORM public.v1318_citizen_feedback(w,c1,'confirmed','');
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 PERFORM public.v55_close_complaint('kmc',c1,'');
 IF (SELECT status FROM public.complaints WHERE id=c2)<>'in_progress' THEN RAISE EXCEPTION 'Shared closure affected another report'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(citizen,true),true);
 PERFORM public.v1318_citizen_feedback(w,c2,'disputed','The second reported issue still remains');
 result:=app_private.v42_citizen_progress(c1);
 IF result->>'public_status'<>'resolved' OR result#>>'{public_work,0,status}'<>'verified' OR (SELECT status FROM public.complaints WHERE id=c2)<>'in_progress' THEN RAISE EXCEPTION 'Shared dispute reopened a resolved report'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.v14_my_work_proofs(c1) x WHERE x.order_status='verified' AND NOT x.can_respond) THEN RAISE EXCEPTION 'Closed citizen evidence projection changed'; END IF;
 IF has_function_privilege('authenticated','public.v51_guest_approved_evidence(text)','execute') THEN RAISE EXCEPTION 'Guest evidence service permission widened'; END IF;
END $$;

-- Seed a verified complaint with elapsed response window for the concurrent closure test.
INSERT INTO public.complaints(id,reference_number,status,assigned_department_id,assigned_department_ids,sanitized_description,is_demonstration,citizen_id) VALUES
('55000000-0000-4000-8000-000000000031','TEST-55-CONCURRENT','in_progress','kmc',ARRAY['kmc'],'Concurrency test only',false,'00000000-0000-4000-8000-000000000005');
INSERT INTO public.complaint_issues(complaint_id,department_id,status) VALUES('55000000-0000-4000-8000-000000000031','kmc','in_progress');
INSERT INTO public.department_work_orders(id,department_id,officer_id,anchor_complaint_id,status,assigned_at,due_at,effective_deadline_at,submitted_at) VALUES
('55000000-0000-4000-8000-000000000032','kmc','00000000-0000-4000-8000-000000000002','55000000-0000-4000-8000-000000000031','in_progress',now()-interval '5 days',now()-interval '3 days',now()-interval '3 days',now()-interval '4 days');
INSERT INTO public.department_work_order_reports(order_id,complaint_id,department_id) VALUES('55000000-0000-4000-8000-000000000032','55000000-0000-4000-8000-000000000031','kmc');
INSERT INTO public.department_work_evidence(order_id,decision,location_result,submitted_at) VALUES('55000000-0000-4000-8000-000000000032','approved','near',now()-interval '4 days');
UPDATE public.department_work_orders SET status='verified',reviewed_at=now()-interval '73 hours' WHERE id='55000000-0000-4000-8000-000000000032';
