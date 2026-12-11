-- V55: authoritative complaint lifecycle, scoped to current assignments.
CREATE OR REPLACE FUNCTION app_private.v55_required_departments(p_complaint uuid)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(array_agg(d.department_id ORDER BY d.ord),'{}'::text[])
 FROM public.complaints c
 CROSS JOIN LATERAL unnest(CASE WHEN cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))>0
 THEN c.assigned_department_ids ELSE ARRAY[c.assigned_department_id] END) WITH ORDINALITY d(department_id,ord)
 WHERE c.id=p_complaint AND d.department_id IS NOT NULL
 AND (NOT EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=d.department_id AND i.status='rejected')
 OR EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=d.department_id AND i.status NOT IN ('rejected','duplicate')));
$$;
REVOKE ALL ON FUNCTION app_private.v55_required_departments(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION app_private.v55_aggregate_state(p_required integer,p_verified integer,p_work integer,p_accepted boolean)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN p_required=0 THEN 'rejected'
 WHEN p_verified>0 AND p_verified<p_required THEN 'partly_resolved'
 WHEN p_work>0 OR p_verified>0 THEN 'in_progress'
 WHEN p_accepted THEN 'accepted' ELSE 'assigned' END;
$$;
REVOKE ALL ON FUNCTION app_private.v55_aggregate_state(integer,integer,integer,boolean) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION app_private.v55_recompute(p_complaint uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.complaints%ROWTYPE; required text[]; v_verified integer; v_work integer; v_accepted boolean; next_state text; next_primary text; next_labels text[];
BEGIN
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Complaint not found'; END IF;
 IF c.status IN ('submitted','under_review','resolved','rejected') OR c.assigned_department_id IS NULL THEN RETURN c.status; END IF;
 required:=app_private.v55_required_departments(c.id);
 SELECT count(DISTINCT r.department_id) FILTER(WHERE o.status='verified'),
 count(DISTINCT r.department_id) FILTER(WHERE o.status IN ('assigned','in_progress','pending_review','returned','verified'))
 INTO v_verified,v_work FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id AND o.department_id=r.department_id
 WHERE r.complaint_id=c.id AND r.department_id=ANY(required);
 SELECT EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=ANY(required) AND i.status='accepted') INTO v_accepted;
 next_state:=app_private.v55_aggregate_state(cardinality(required),v_verified,v_work,v_accepted OR c.status='accepted');
 next_primary:=CASE WHEN cardinality(required)>0 AND NOT(c.assigned_department_id=ANY(required)) THEN required[1] ELSE c.assigned_department_id END;
 next_labels:=CASE WHEN next_primary IS DISTINCT FROM c.assigned_department_id THEN array_prepend(next_primary,array_remove(c.assigned_department_ids,next_primary)) ELSE c.assigned_department_ids END;
 IF next_state IS DISTINCT FROM c.status OR next_primary IS DISTINCT FROM c.assigned_department_id THEN
  UPDATE public.complaints SET status=next_state,assigned_department_id=next_primary,assigned_department_ids=next_labels,updated_at=clock_timestamp() WHERE id=c.id;
  IF next_state IS DISTINCT FROM c.status THEN
   INSERT INTO public.complaint_timeline_events(complaint_id,status,title,title_urdu,description,description_urdu,actor_role,actor_id)
   VALUES(c.id,next_state,'Complaint progress updated','شکایت کی پیش رفت','Department progress has been updated.','محکمانہ کارروائی کی پیش رفت درج کی گئی۔','system',NULL);
   IF next_state<>'rejected' THEN
    INSERT INTO public.complaint_notification_outbox(complaint_id,recipient_email,recipient_name,event_type,status,payload)
    SELECT c.id,trim(x.citizen_email),coalesce(x.citizen_name,'Citizen'),'status_updated',next_state,
    jsonb_build_object('reference_number',c.reference_number,'status',next_state,'title_en','Complaint progress updated','title_ur','شکایت کی پیش رفت','note_en','Department progress has been updated.','note_ur','محکمانہ کارروائی کی پیش رفت درج کی گئی۔','department_id',next_primary,'timestamp',now())
    FROM public.complaint_citizen_private x WHERE x.complaint_id=c.id AND nullif(trim(x.citizen_email),'') IS NOT NULL;
   END IF;
  END IF;
 END IF;
 RETURN next_state;
END $$;
REVOKE ALL ON FUNCTION app_private.v55_recompute(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.v16_sync_complaint_to_work_order(p_department text,p_complaint_id uuid,p_title_en text,p_title_ur text,p_note_en text,p_note_ur text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.complaints%ROWTYPE; next_state text;
BEGIN
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint_id FOR UPDATE;
 IF NOT FOUND OR c.status IN ('under_review','resolved','rejected') OR NOT coalesce(p_department=ANY(app_private.v55_required_departments(c.id)),false)
 OR NOT EXISTS(SELECT 1 FROM public.department_work_order_reports r WHERE r.complaint_id=c.id AND r.department_id=p_department)
 THEN RAISE EXCEPTION 'Complaint scope unavailable for dispatch'; END IF;
 UPDATE public.complaint_issues SET status='in_progress',updated_at=clock_timestamp()
 WHERE complaint_id=c.id AND department_id=p_department AND status IN ('assigned','accepted');
 next_state:=app_private.v55_recompute(c.id);
 INSERT INTO public.complaint_timeline_events(complaint_id,status,title,title_urdu,description,description_urdu,actor_role,actor_id)
 VALUES(c.id,next_state,p_title_en,p_title_ur,p_note_en,p_note_ur,'department_staff',auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.v16_sync_complaint_to_work_order(text,uuid,text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;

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
    OR v_case.status NOT IN ('in_progress','partly_resolved') OR cardinality(app_private.v55_required_departments(p_complaint))=0 THEN RETURN false; END IF;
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

CREATE OR REPLACE FUNCTION app_private.v291_review_proof(p_order uuid, p_approve boolean, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_order public.department_work_orders%ROWTYPE; v_proof public.department_work_evidence%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM public.department_work_orders WHERE id=p_order FOR UPDATE;
  IF v_order.id IS NULL OR public.v16_staff_operational_access(auth.uid(),v_order.department_id,'head') IS NOT TRUE THEN
    RAISE EXCEPTION 'Head authorization required' USING ERRCODE='42501'; END IF;
  IF p_approve IS NULL THEN RAISE EXCEPTION 'Review decision required' USING ERRCODE='22023'; END IF;
  IF v_order.status<>'pending_review' THEN RAISE EXCEPTION 'No pending evidence'; END IF;
  SELECT * INTO v_proof FROM public.department_work_evidence
    WHERE order_id=p_order AND decision='pending' ORDER BY submitted_at DESC LIMIT 1 FOR UPDATE;
  IF v_proof.id IS NULL THEN RAISE EXCEPTION 'No pending photograph'; END IF;
  IF p_approve AND (v_proof.location_result IS DISTINCT FROM 'near' OR v_proof.duplicate_warning OR coalesce(v_proof.provisional_location_match,false))
    AND length(trim(coalesce(p_note,''))) < 20 THEN
    RAISE EXCEPTION 'Review justification required for location or duplicate warnings'; END IF;
  UPDATE public.department_work_evidence SET decision=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    decided_at=now(),decided_by=auth.uid(),decision_note=left(coalesce(p_note,''),1200)
    WHERE id=v_proof.id;
  UPDATE public.department_work_orders SET status=CASE WHEN p_approve THEN 'verified' ELSE 'returned' END,
    citizen_dispute_pending=CASE WHEN p_approve THEN false ELSE citizen_dispute_pending END,
    reviewed_by=auth.uid(),reviewed_at=now(),review_note=left(coalesce(p_note,''),1200),updated_at=now()
    WHERE id=p_order;
  INSERT INTO public.department_work_events(order_id,actor_id,event_type,detail)
    VALUES(p_order,auth.uid(),CASE WHEN p_approve THEN 'evidence_approved' ELSE 'evidence_rejected' END,
      left(coalesce(p_note,''),200));
END;
$function$;

CREATE OR REPLACE FUNCTION public.v1318_citizen_feedback(p_order uuid, p_complaint uuid, p_verdict text, p_note text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_order public.department_work_orders%ROWTYPE; v_evidence uuid;
BEGIN
  IF p_verdict IS NULL OR p_verdict NOT IN ('confirmed','disputed') OR length(coalesce(p_note,''))>1000
    OR (p_verdict='disputed' AND length(trim(coalesce(p_note,'')))<10) THEN
    RAISE EXCEPTION 'Invalid feedback'; END IF;
  SELECT o.* INTO v_order
    FROM public.department_work_orders o
    JOIN public.department_work_order_reports r ON r.order_id=o.id
    JOIN public.complaints c ON c.id=r.complaint_id
    WHERE o.id=p_order AND r.complaint_id=p_complaint
      AND c.citizen_id=auth.uid() AND c.status NOT IN ('resolved','rejected')
    FOR UPDATE OF o;
  IF v_order.id IS NULL OR v_order.status<>'verified' OR v_order.reviewed_at IS NULL
    OR now()>v_order.reviewed_at+interval '72 hours' THEN
    RAISE EXCEPTION 'Citizen review is unavailable or its 72-hour window has closed' USING ERRCODE='42501';
  END IF;
  SELECT e.id INTO v_evidence FROM public.department_work_evidence e
    WHERE e.order_id=p_order AND e.decision='approved'
    ORDER BY e.submitted_at DESC LIMIT 1;
  IF v_evidence IS NULL THEN RAISE EXCEPTION 'No approved proof is available'; END IF;
  INSERT INTO public.department_work_feedback(evidence_id,order_id,complaint_id,citizen_id,verdict,note)
    VALUES(v_evidence,p_order,p_complaint,auth.uid(),p_verdict,trim(coalesce(p_note,'')))
  ON CONFLICT (evidence_id,complaint_id) DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'Feedback has already been recorded'; END IF;
  IF p_verdict='disputed' THEN
    UPDATE public.department_work_orders SET status='returned',citizen_dispute_pending=true,
      review_note='Citizen reported unresolved work; officer rework is required',
      due_at=statement_timestamp()+interval '48 hours',effective_deadline_at=statement_timestamp()+interval '48 hours',
      gps_verified=false,gps_exception_review=false,location_verification_id=NULL,
      extension_requested_due_at=NULL,extension_reason=NULL,updated_at=now()
      WHERE id=p_order;
    INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type)
    VALUES(v_order.officer_id,v_order.department_id,'Citizen requested further work','Review the returned work order and its new 48-hour correction deadline.','verification');
    INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type)
    SELECT user_id,v_order.department_id,'Citizen disputed verified work','A complaint requires further fieldwork.','verification'
    FROM public.department_memberships WHERE department_id=v_order.department_id AND staff_role='head' AND status='active';
  END IF;
  INSERT INTO public.department_work_events(order_id,actor_id,event_type,detail)
    VALUES(p_order,auth.uid(),'citizen_feedback',p_verdict);
END;
$function$;

CREATE OR REPLACE FUNCTION public.v23_sync_reviewed_order_issues()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE target uuid;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status NOT IN ('verified','returned') THEN
    RETURN NEW;
  END IF;
  UPDATE public.complaint_issues i SET
    status = CASE WHEN NEW.status='verified' THEN 'completed' ELSE 'in_progress' END,
    updated_at = clock_timestamp()
  FROM public.department_work_order_reports r
  WHERE r.order_id=NEW.id AND r.department_id=NEW.department_id
    AND i.complaint_id=r.complaint_id AND i.department_id=NEW.department_id
    AND i.status NOT IN ('resolved','rejected','duplicate');
  INSERT INTO public.complaint_timeline_events
    (complaint_id,status,title,title_urdu,description,description_urdu,actor_role,actor_id)
  SELECT c.id,c.status,
    CASE WHEN NEW.status='verified' THEN 'Department work verified' ELSE 'Work returned for correction' END,
    CASE WHEN NEW.status='verified' THEN 'محکمے کے کام کی تصدیق' ELSE 'کام اصلاح کے لیے واپس' END,
    CASE WHEN NEW.status='verified' THEN 'Evidence approved; final closure requires citizen review.' ELSE 'Further fieldwork is required.' END,
    CASE WHEN NEW.status='verified' THEN 'ثبوت منظور ہوا۔ حتمی تکمیل کے لیے شہری جائزہ ضروری ہے۔' ELSE 'مزید فیلڈ کارروائی ضروری ہے۔' END,
    'system',NULL
  FROM public.department_work_order_reports r JOIN public.complaints c ON c.id=r.complaint_id
  WHERE r.order_id=NEW.id AND r.department_id=NEW.department_id
    AND c.status IN ('assigned','accepted','in_progress','partly_resolved');
  FOR target IN SELECT r.complaint_id FROM public.department_work_order_reports r WHERE r.order_id=NEW.id ORDER BY r.complaint_id LOOP
    PERFORM app_private.v55_recompute(target);
  END LOOP;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.v42_hod_transfer_complaint(p_complaint uuid, p_source text, p_target text, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=app_private.v38_require_head(p_source); c public.complaints%ROWTYPE; old_labels text[]; labels text[]; order_row record; next_status text;
BEGIN
 IF p_target IS NULL OR p_source=p_target OR coalesce(length(trim(p_reason)),0) NOT BETWEEN 5 AND 500
 OR NOT EXISTS(SELECT 1 FROM public.departments WHERE id=p_target AND is_active)
 THEN RAISE EXCEPTION 'Choose a different active department and enter a reason'; END IF;
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint FOR UPDATE;
 IF NOT FOUND OR c.is_demonstration OR c.status NOT IN ('submitted','assigned','accepted','in_progress','partly_resolved')
 OR app_private.v37_privacy_hold(c.sanitized_description,c.redaction_flags)
 OR EXISTS(SELECT 1 FROM public.ai_classification_reviews r WHERE r.complaint_id=c.id AND r.status='pending')
 THEN RAISE EXCEPTION 'Complaint cannot be transferred'; END IF;
 old_labels:=CASE WHEN cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))>0 THEN c.assigned_department_ids ELSE ARRAY[c.assigned_department_id] END;
 IF NOT coalesce(p_source=ANY(old_labels),false) OR coalesce(p_target=ANY(old_labels),false)
 OR EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=p_source AND i.status IN ('completed','resolved'))
 OR EXISTS(SELECT 1 FROM app_private.v40_false_complaint_flags f WHERE f.complaint_id=c.id AND f.department_id=p_source AND f.status='pending')
 OR EXISTS(SELECT 1 FROM public.department_work_orders o WHERE o.department_id=p_target AND o.anchor_complaint_id=c.id)
 OR EXISTS(SELECT 1 FROM public.department_work_order_reports r WHERE r.complaint_id=c.id AND r.department_id=p_target)
 OR EXISTS(SELECT 1 FROM app_private.v42_released_work_scopes x WHERE x.complaint_id=c.id AND x.department_id=p_target AND x.action='false_complaint')
 THEN RAISE EXCEPTION 'Scope not eligible for transfer'; END IF;
 SELECT array_agg(CASE WHEN x=p_source THEN p_target ELSE x END ORDER BY ord) INTO labels FROM unnest(old_labels) WITH ORDINALITY AS u(x,ord);
 IF cardinality(labels) NOT BETWEEN 1 AND 2 OR EXISTS(SELECT 1 FROM unnest(labels) x WHERE x IS NULL) THEN RAISE EXCEPTION 'Invalid routing state'; END IF;
 FOR order_row IN SELECT r.order_id FROM public.department_work_order_reports r WHERE r.complaint_id=c.id AND r.department_id=p_source ORDER BY r.order_id LOOP
  PERFORM app_private.v42_release_scope(order_row.order_id,c.id,p_source,actor,'department_transfer',trim(p_reason));
 END LOOP;
 -- Do not remove historical issue rows; only close the source department's active scope.
 UPDATE public.complaint_issues SET status='rejected',updated_at=now() WHERE complaint_id=c.id AND department_id=p_source AND status IN ('assigned','under_review','accepted','in_progress');
 INSERT INTO public.complaint_issues(complaint_id,department_id,issue_type,evidence_span,status)
 VALUES(c.id,p_target,'human_verified_department_transfer',app_private.v37_safe_text(c.sanitized_description),'assigned');
 next_status:=CASE WHEN EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=ANY(labels) AND i.status='resolved') THEN 'partly_resolved'
 WHEN EXISTS(SELECT 1 FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=c.id AND o.department_id=ANY(labels) AND o.status IN ('in_progress','returned','pending_review','verified')) THEN 'in_progress'
 ELSE 'assigned' END;
 UPDATE public.complaints SET assigned_department_id=labels[1],assigned_department_ids=labels,is_multilabel=cardinality(labels)>1,status=next_status,updated_at=now() WHERE id=c.id;
 INSERT INTO public.complaint_timeline_events(complaint_id,status,title,title_urdu,description,description_urdu,actor_role,actor_id)
 VALUES(c.id,next_status,'Department routing updated','محکمہ تبدیل کیا گیا','Your complaint was redirected to the responsible department.','آپ کی شکایت متعلقہ محکمے کو منتقل کر دی گئی ہے۔','department_staff',actor);
 INSERT INTO public.complaint_audit_logs(complaint_id,actor_user_id,action,previous_state,new_state,details)
 VALUES(c.id,actor,'hod_department_transfer',jsonb_build_object('departments',old_labels,'status',c.status),jsonb_build_object('departments',labels,'status',next_status),jsonb_build_object('reason',app_private.v37_safe_text(trim(p_reason)),'source',p_source,'target',p_target));
 PERFORM app_private.v55_recompute(c.id);
 RETURN jsonb_build_object('success',true,'assignedDepartments',labels);
END $function$;

CREATE OR REPLACE FUNCTION public.v40_decide_false_flag(p_flag uuid, p_department text, p_approve boolean, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=app_private.v38_require_head(p_department); f app_private.v40_false_complaint_flags%ROWTYPE; c public.complaints%ROWTYPE; o public.department_work_orders%ROWTYPE; labels text[]; next_status text;
BEGIN
 IF p_approve IS NULL OR coalesce(length(trim(p_note)),0) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Review reason required'; END IF;
 SELECT * INTO f FROM app_private.v40_false_complaint_flags WHERE id=p_flag AND department_id=p_department;
 IF NOT FOUND OR f.status<>'pending' THEN RAISE EXCEPTION 'Flag no longer pending'; END IF;
 SELECT * INTO c FROM public.complaints WHERE id=f.complaint_id FOR UPDATE;
 SELECT * INTO o FROM public.department_work_orders WHERE id=f.order_id FOR UPDATE;
 SELECT * INTO f FROM app_private.v40_false_complaint_flags WHERE id=p_flag AND department_id=p_department FOR UPDATE;
 IF NOT FOUND OR f.status<>'pending' OR o.department_id IS DISTINCT FROM p_department OR o.officer_id IS DISTINCT FROM f.officer_id THEN RAISE EXCEPTION 'Assignment changed'; END IF;
 IF p_approve THEN
  labels:=CASE WHEN cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))>0 THEN c.assigned_department_ids ELSE ARRAY[c.assigned_department_id] END;
  IF c.status IN ('resolved','rejected') OR NOT coalesce(p_department=ANY(labels),false) THEN RAISE EXCEPTION 'Complaint no longer eligible'; END IF;
  PERFORM app_private.v42_release_scope(o.id,c.id,p_department,actor,'false_complaint',trim(p_note));
  UPDATE public.complaint_issues SET status='rejected',updated_at=now() WHERE complaint_id=c.id AND department_id=p_department AND status NOT IN ('resolved','duplicate');
  IF NOT EXISTS(SELECT 1 FROM unnest(labels) d WHERE NOT EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=d AND i.status='rejected') OR EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=d AND i.status NOT IN ('rejected','duplicate'))) THEN next_status:='rejected';
  ELSE next_status:=c.status; END IF;
  UPDATE public.complaints SET status=next_status,updated_at=now() WHERE id=c.id;
  INSERT INTO public.complaint_timeline_events(complaint_id,status,title,title_urdu,description,description_urdu,actor_role,actor_id)
  VALUES(c.id,next_status,'Department reviewed reported issue','محکمانہ جائزہ مکمل',CASE WHEN next_status='rejected' THEN 'The department reviewed and closed this complaint because the reported issue could not be confirmed.' ELSE 'One department closed its scope after reviewing the reported issue. Other departments are unaffected.' END,
  CASE WHEN next_status='rejected' THEN 'متعلقہ محکمے نے جائزے کے بعد شکایت بند کر دی۔' ELSE 'ایک محکمے نے اپنا حصہ بند کیا۔ دوسرے محکمے متاثر نہیں ہوئے۔' END,'department_staff',actor);
 ELSE
  INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type)
  VALUES(f.officer_id,p_department,'Complaint flag declined','The assignment remains active; continue work.','verification');
 END IF;
 UPDATE app_private.v40_false_complaint_flags SET status=CASE WHEN p_approve THEN 'approved' ELSE 'declined' END,reviewed_by=actor,reviewed_at=now(),review_note=app_private.v37_safe_text(trim(p_note)) WHERE id=f.id;
 INSERT INTO public.complaint_audit_logs(complaint_id,actor_user_id,action,previous_state,new_state,details)
 VALUES(c.id,actor,'hod_false_complaint_decision',jsonb_build_object('flag','pending'),jsonb_build_object('flag',CASE WHEN p_approve THEN 'approved' ELSE 'declined' END),jsonb_build_object('flagId',f.id,'department',p_department));
 IF p_approve THEN PERFORM app_private.v55_recompute(c.id); END IF;
 RETURN jsonb_build_object('success',true);
END $function$;

CREATE OR REPLACE FUNCTION app_private.v42_guard_closed_scope()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF EXISTS(SELECT 1 FROM app_private.v42_released_work_scopes x
 WHERE x.complaint_id=NEW.complaint_id AND x.department_id=NEW.department_id AND x.action='false_complaint')
 THEN RAISE EXCEPTION 'This complaint scope was closed by supervisor review' USING ERRCODE='23514'; END IF;
 IF NOT coalesce(NEW.department_id=ANY(app_private.v55_required_departments(NEW.complaint_id)),false) OR NOT EXISTS(SELECT 1 FROM public.complaints c WHERE c.id=NEW.complaint_id AND c.status NOT IN ('submitted','under_review','resolved','rejected')) OR NOT EXISTS(SELECT 1 FROM public.department_work_orders o WHERE o.id=NEW.order_id AND o.department_id=NEW.department_id AND o.status IN ('assigned','in_progress','returned')) THEN RAISE EXCEPTION 'Complaint scope or work order is not available for assignment' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION app_private.v42_citizen_progress(p_complaint uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE c public.complaints%ROWTYPE; labels text[]; issues jsonb; work jsonb; updates jsonb; stage text; display text; category text; routed_at timestamptz; closed_at timestamptz;
BEGIN
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint AND NOT is_demonstration LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('found',false); END IF;
 IF c.status='resolved' THEN SELECT coalesce(min(t.created_at),c.updated_at) INTO closed_at FROM public.complaint_timeline_events t WHERE t.complaint_id=c.id AND t.status='resolved'; END IF;
 labels:=CASE WHEN c.status IN ('submitted','under_review') THEN '{}'::text[] WHEN cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))>0 THEN c.assigned_department_ids WHEN c.assigned_department_id IS NOT NULL THEN ARRAY[c.assigned_department_id] ELSE '{}'::text[] END;
 SELECT coalesce(jsonb_agg(jsonb_build_object('department_id',d.id,'department_name',d.name,'status',coalesce(i.status,'assigned'),'display_status',CASE coalesce(i.status,'assigned') WHEN 'in_progress' THEN 'Assigned to field officer' WHEN 'completed' THEN 'Department work verified' WHEN 'resolved' THEN 'Resolved' WHEN 'rejected' THEN 'Closed after review' ELSE 'Sent to department' END) ORDER BY d.id),'[]'::jsonb)
 INTO issues FROM public.departments d LEFT JOIN LATERAL(SELECT status FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=d.id ORDER BY CASE WHEN i.status='rejected' THEN 1 WHEN i.status='duplicate' THEN 2 ELSE 0 END, i.updated_at DESC NULLS LAST, i.id LIMIT 1)i ON true WHERE d.id=ANY(labels);
 SELECT coalesce(jsonb_agg(jsonb_build_object('department',o.department_id,'assignedAt',o.assigned_at,'originalDeadline',o.original_due_at,'deadlineHistory',coalesce((SELECT jsonb_agg(jsonb_build_object('previous',h.previous_deadline,'revised',h.extended_deadline,'at',h.authorized_at) ORDER BY h.authorized_at) FROM public.work_order_deadline_history h WHERE h.order_id=o.id),'[]'::jsonb),'deadline',coalesce(o.effective_deadline_at,o.due_at),'status',CASE WHEN c.status='resolved' AND EXISTS(SELECT 1 FROM public.complaint_issues ci WHERE ci.complaint_id=c.id AND ci.department_id=o.department_id AND ci.status='resolved') THEN 'verified' ELSE o.status END,'serverNow',now()) ORDER BY o.assigned_at),'[]'::jsonb)
 INTO work FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=c.id AND o.department_id=ANY(labels);
 stage:=CASE WHEN c.status='under_review' THEN 'submitted' ELSE c.status END;
 display:=CASE stage WHEN 'under_review' THEN 'Under review' WHEN 'submitted' THEN 'Complaint received' WHEN 'assigned' THEN 'Sent to department' WHEN 'accepted' THEN 'Department received complaint' WHEN 'in_progress' THEN 'Assigned to field officer' WHEN 'partly_resolved' THEN 'Partially resolved' WHEN 'resolved' THEN 'Resolved' WHEN 'rejected' THEN 'Closed after review' ELSE 'Complaint received' END;
 SELECT name INTO category FROM public.departments WHERE id=labels[1];
 SELECT coalesce(jsonb_agg(jsonb_build_object('status',e.status,'at',e.at,'message',e.message,'department',e.department) ORDER BY e.at,e.status),'[]'::jsonb) INTO updates FROM (
 SELECT DISTINCT status,at,message,department FROM (
 SELECT 'submitted'::text status,c.created_at at,'Complaint received'::text message,NULL::text department
 UNION ALL
 SELECT t.status::text,t.created_at,CASE t.status WHEN 'under_review' THEN 'Complaint under review' WHEN 'assigned' THEN 'Sent to responsible department' WHEN 'accepted' THEN 'Department accepted complaint' WHEN 'in_progress' THEN 'Department action recorded' WHEN 'partly_resolved' THEN 'Partially resolved' WHEN 'resolved' THEN 'Complaint resolved' WHEN 'rejected' THEN 'Complaint rejected' END,NULL::text FROM public.complaint_timeline_events t WHERE t.complaint_id=c.id AND t.status IN ('assigned','accepted','in_progress','partly_resolved','resolved','rejected') AND (t.status NOT IN ('assigned','accepted','in_progress') OR cardinality(labels)>0)
 UNION ALL
 SELECT v.status,v.at,v.message,d.name FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id JOIN public.departments d ON d.id=o.department_id CROSS JOIN LATERAL (VALUES
 ('officer_assigned',greatest(o.assigned_at,r.attached_at),'Field officer assigned'),
 ('work_started',o.started_at,'Field work started'),
 ('evidence_submitted',o.submitted_at,'Work submitted for departmental verification'),
 ('extension_requested',o.extension_requested_at,'Deadline extension requested'),
 ('extension_decided',o.extension_decided_at,'Deadline extension decision recorded'),
 ('work_verified',CASE WHEN o.status='verified' THEN o.reviewed_at END,'Department verified work'),
 ('work_returned',CASE WHEN o.status='returned' THEN o.reviewed_at END,'Work returned for further action'),
 ('work_rejected',o.rejected_at,'Department task closed after review')
 ) v(status,at,message) WHERE r.complaint_id=c.id AND o.department_id=ANY(labels) AND v.at IS NOT NULL AND v.at>=r.attached_at
 UNION ALL
 SELECT m.status,m.happened_at,CASE m.status WHEN 'officer_assigned' THEN 'Field officer assigned' WHEN 'work_started' THEN 'Field work started' WHEN 'evidence_submitted' THEN 'Work submitted for departmental verification' WHEN 'extension_requested' THEN 'Deadline extension requested' WHEN 'extension_decided' THEN 'Deadline extension decision recorded' WHEN 'work_verified' THEN 'Department verified work' WHEN 'work_returned' THEN 'Work returned for further action' WHEN 'work_rejected' THEN 'Department task closed after review' END,d.name
 FROM app_private.v42_work_milestones m JOIN public.departments d ON d.id=m.department_id WHERE m.complaint_id=c.id AND m.department_id=ANY(labels)
 UNION ALL
 SELECT 'deadline_extended',h.authorized_at,'Deadline extended',d.name FROM public.work_order_deadline_history h JOIN public.department_work_order_reports r ON r.order_id=h.order_id JOIN public.departments d ON d.id=h.department_id WHERE r.complaint_id=c.id AND h.department_id=ANY(labels) AND h.authorized_at>=r.attached_at
 ) recorded WHERE at IS NOT NULL AND (closed_at IS NULL OR at<=closed_at)
 ) e;
 IF stage IN ('assigned','accepted','in_progress') AND jsonb_array_length(work)>0 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(work) w WHERE w->>'status'<>'pending_review') THEN display:='Awaiting department verification'; END IF;
 RETURN jsonb_build_object('found',true,'public_status',stage,'display_status',display,'public_category',coalesce(category,'Municipal Services'),'submitted_at',c.created_at,'updated_at',greatest(c.updated_at,(SELECT max((e->>'at')::timestamptz) FROM jsonb_array_elements(updates) e)),'public_updates',updates,'is_multilabel',cardinality(labels)>1,'public_issues',issues,'public_work',work);
END $function$;

CREATE OR REPLACE FUNCTION public.staff_update_complaint_status(p_complaint_id uuid, p_new_status text, p_title_en text, p_title_ur text, p_note_en text, p_note_ur text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF p_new_status IS NULL OR p_new_status NOT IN ('accepted','in_progress') THEN
  RAISE EXCEPTION 'Use the authorized complaint lifecycle action' USING ERRCODE='42501';
 END IF;
 IF p_new_status='in_progress' AND NOT EXISTS(SELECT 1 FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=p_complaint_id AND o.status IN ('assigned','in_progress','pending_review','returned','verified')) THEN
  RAISE EXCEPTION 'Field assignment is required before marking work in progress' USING ERRCODE='23514';
 END IF;
 IF EXISTS(SELECT 1 FROM public.complaints c WHERE c.id=p_complaint_id AND c.status='partly_resolved') THEN RAISE EXCEPTION 'Use the authorized department lifecycle action for partially resolved complaints'; END IF;
 RETURN app_private.v26_update_complaint_status(p_complaint_id,p_new_status,p_title_en,p_title_ur,p_note_en,p_note_ur);
END;
$function$;

-- Approval uses the actual note and preserves warning checks and officer score accounting.
CREATE OR REPLACE FUNCTION public.v55_approve_resolution(p_order uuid,p_note text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF length(coalesce(p_note,''))>1200 THEN RAISE EXCEPTION 'Review note is too long'; END IF;
 PERFORM app_private.v38_require_head((SELECT department_id FROM public.department_work_orders WHERE id=p_order));
 RETURN app_private.v291_approve_resolution(p_order,trim(coalesce(p_note,'')));
END $$;
REVOKE ALL ON FUNCTION public.v55_approve_resolution(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v55_approve_resolution(uuid,text) TO authenticated;

-- Closure is per citizen report, not per shared work order. Lock evidence orders before complaint.
CREATE OR REPLACE FUNCTION public.v55_close_complaint(p_department text,p_complaint uuid,p_nonresponse_reason text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=app_private.v38_require_head(p_department); c public.complaints%ROWTYPE; dept text; proof uuid; reviewed timestamptz; silent boolean:=false; required text[];
BEGIN
 PERFORM o.id FROM public.department_work_orders o JOIN public.department_work_order_reports r ON r.order_id=o.id
 WHERE r.complaint_id=p_complaint ORDER BY o.id FOR UPDATE OF o;
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint FOR UPDATE;
 IF NOT FOUND OR c.is_demonstration OR c.assigned_department_id IS DISTINCT FROM p_department THEN RAISE EXCEPTION 'Primary department head required' USING ERRCODE='42501'; END IF;
 IF c.status='resolved' THEN RETURN jsonb_build_object('success',true,'alreadyClosed',true); END IF;
 IF c.status NOT IN ('in_progress','partly_resolved') THEN RAISE EXCEPTION 'Complaint is not ready for final review'; END IF;
 required:=app_private.v55_required_departments(c.id);
 IF cardinality(required)=0 THEN RAISE EXCEPTION 'No active department scope'; END IF;
 FOREACH dept IN ARRAY required LOOP
  proof:=NULL;reviewed:=NULL;
  SELECT e.id,o.reviewed_at INTO proof,reviewed FROM public.department_work_order_reports r
  JOIN public.department_work_orders o ON o.id=r.order_id AND o.status='verified' AND o.department_id=dept
  JOIN public.department_work_evidence e ON e.order_id=o.id AND e.decision='approved'
  WHERE r.complaint_id=c.id AND r.department_id=dept ORDER BY e.submitted_at DESC,e.id LIMIT 1;
  IF proof IS NULL OR reviewed IS NULL THEN RAISE EXCEPTION 'All responsible departments must verify their work first'; END IF;
  IF EXISTS(SELECT 1 FROM public.department_work_feedback f WHERE f.evidence_id=proof AND f.complaint_id=c.id AND f.verdict='disputed') THEN RAISE EXCEPTION 'Citizen dispute requires fresh evidence'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.department_work_feedback f WHERE f.evidence_id=proof AND f.complaint_id=c.id AND f.verdict='confirmed') THEN
   IF reviewed>now()-interval '72 hours' THEN RAISE EXCEPTION 'Citizen response period is still open'; END IF;
   silent:=true;
  END IF;
 END LOOP;
 IF silent THEN
  IF length(trim(coalesce(p_nonresponse_reason,''))) NOT BETWEEN 20 AND 1200 THEN RAISE EXCEPTION 'Document a 20–1200 character nonresponse closure reason'; END IF;
  INSERT INTO public.department_work_closure_reviews(complaint_id,actor_id,reason,recorded_at)
  VALUES(c.id,actor,app_private.v37_safe_text(trim(p_nonresponse_reason)),now())
  ON CONFLICT(complaint_id) DO UPDATE SET actor_id=EXCLUDED.actor_id,reason=EXCLUDED.reason,recorded_at=EXCLUDED.recorded_at;
 END IF;
 PERFORM app_private.v55_recompute(c.id);
 IF NOT public.v1318_resolution_ready(c.id) THEN RAISE EXCEPTION 'Final closure requirements not met'; END IF;
 PERFORM app_private.v26_update_complaint_status(c.id,'resolved','Work completed and verified','کام مکمل اور تصدیق شدہ','Final complaint closure confirmed.','شکایت کی حتمی تکمیل کی تصدیق ہو گئی۔');
 UPDATE public.complaint_issues SET status='resolved',updated_at=clock_timestamp() WHERE complaint_id=c.id AND department_id=ANY(required) AND status='completed';
 INSERT INTO public.complaint_audit_logs(complaint_id,actor_user_id,action,previous_state,new_state,details)
 VALUES(c.id,actor,'hod_final_closure',jsonb_build_object('status',c.status),jsonb_build_object('status','resolved'),jsonb_build_object('nonresponse',silent,'departments',required));
 RETURN jsonb_build_object('success',true,'alreadyClosed',false);
END $$;
REVOKE ALL ON FUNCTION public.v55_close_complaint(text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v55_close_complaint(text,uuid,text) TO authenticated;

-- Retire the old bulk-closure logic; each eligible primary report uses the same closure rules.
CREATE OR REPLACE FUNCTION public.v1318_close_verified_order(p_order uuid,p_nonresponse_reason text DEFAULT '')
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE dept text; target uuid; result jsonb; closed_count integer:=0;
BEGIN
 SELECT department_id INTO dept FROM public.department_work_orders WHERE id=p_order AND status='verified';
 IF dept IS NULL THEN RAISE EXCEPTION 'Verified order required'; END IF;
 PERFORM app_private.v38_require_head(dept);
 FOR target IN SELECT c.id FROM public.complaints c JOIN public.department_work_order_reports r ON r.complaint_id=c.id
 WHERE r.order_id=p_order AND c.assigned_department_id=dept AND c.status NOT IN ('resolved','rejected') ORDER BY c.id LOOP
  result:=public.v55_close_complaint(dept,target,p_nonresponse_reason);
  IF result->>'alreadyClosed'='false' THEN closed_count:=closed_count+1; END IF;
 END LOOP;
 RETURN closed_count;
END $$;

-- Reject only an unassigned scope. Never reject another department or a dispatched report.
CREATE OR REPLACE FUNCTION public.v55_reject_scope(p_department text,p_complaint uuid,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=app_private.v38_require_head(p_department); c public.complaints%ROWTYPE; next_state text; safe_reason text;
BEGIN
 IF length(trim(coalesce(p_reason,''))) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Provide a reason of 5–500 characters'; END IF;
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint FOR UPDATE;
 IF NOT FOUND OR c.is_demonstration OR c.status NOT IN ('assigned','accepted','in_progress','partly_resolved')
 OR NOT coalesce(p_department=ANY(app_private.v55_required_departments(c.id)),false)
 OR EXISTS(SELECT 1 FROM public.department_work_order_reports r WHERE r.complaint_id=c.id AND r.department_id=p_department)
 OR EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=p_department AND i.status IN ('completed','resolved'))
 OR EXISTS(SELECT 1 FROM public.ai_classification_reviews x WHERE x.complaint_id=c.id AND x.status='pending')
 THEN RAISE EXCEPTION 'Only an eligible unassigned department scope may be rejected'; END IF;
 safe_reason:=app_private.v37_safe_text(trim(p_reason));
 UPDATE public.complaint_issues SET status='rejected',updated_at=clock_timestamp()
 WHERE complaint_id=c.id AND department_id=p_department AND status NOT IN ('rejected','duplicate');
 IF NOT FOUND THEN RAISE EXCEPTION 'No active issue to reject'; END IF;
 next_state:=app_private.v55_recompute(c.id);
 INSERT INTO public.complaint_audit_logs(complaint_id,actor_user_id,action,previous_state,new_state,details)
 VALUES(c.id,actor,'hod_scope_rejection',jsonb_build_object('status',c.status),jsonb_build_object('status',next_state),jsonb_build_object('department',p_department,'reason',safe_reason));
 INSERT INTO public.complaint_timeline_events(complaint_id,status,title,title_urdu,description,description_urdu,actor_role,actor_id)
 VALUES(c.id,next_state,'Department review decision','محکمانہ فیصلہ','The department closed its assigned scope after review.','محکمے نے اپنا متعلقہ حصہ جائزے کے بعد بند کیا۔','department_staff',actor);
 INSERT INTO public.complaint_notification_outbox(complaint_id,recipient_email,recipient_name,event_type,status,payload)
 SELECT c.id,trim(x.citizen_email),coalesce(x.citizen_name,'Citizen'),'status_updated',next_state,
 jsonb_build_object('reference_number',c.reference_number,'status',next_state,'title_en','Department review decision','note_en','Your complaint status has been updated.','department_id',p_department,'timestamp',now())
 FROM public.complaint_citizen_private x WHERE x.complaint_id=c.id AND nullif(trim(x.citizen_email),'') IS NOT NULL AND (next_state='rejected' OR next_state=c.status);
 RETURN jsonb_build_object('success',true,'status',next_state);
END $$;
REVOKE ALL ON FUNCTION public.v55_reject_scope(text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v55_reject_scope(text,uuid,text) TO authenticated;

-- Legacy assignment and detachment must use the same scope rules.
CREATE OR REPLACE FUNCTION public.v1318_assign_work(p_department text, p_anchor uuid, p_reports uuid[], p_case_label text, p_officer uuid, p_due timestamp with time zone, p_instructions text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_id uuid;
  target uuid;
  v_existing public.department_work_orders%ROWTYPE;
  v_now timestamptz := now();
BEGIN
  IF NOT public.v1318_is_department_head(p_department) THEN
    RAISE EXCEPTION 'Assignment restricted to department head' USING ERRCODE = '42501';
  END IF;
  IF p_anchor IS NULL OR p_reports IS NULL OR array_length(p_reports, 1) IS NULL
    OR array_length(p_reports, 1) > 100 OR (p_anchor = ANY(p_reports)) IS NOT TRUE
    OR length(trim(coalesce(p_case_label, ''))) NOT BETWEEN 1 AND 80
    OR length(trim(coalesce(p_instructions, ''))) NOT BETWEEN 8 AND 1200
    OR p_due IS NULL OR p_due <= v_now OR p_due > v_now + interval '90 days' THEN
    RAISE EXCEPTION 'Invalid assignment details';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.department_memberships m
    WHERE m.user_id = p_officer
      AND m.department_id = p_department
      AND m.status = 'active'
      AND m.staff_role = 'officer'
  ) THEN
    RAISE EXCEPTION 'Officer is not active for this department' USING ERRCODE = '42501';
  END IF;
  -- Lock reports in stable order before checking their current routing.
  PERFORM c.id FROM public.complaints c WHERE c.id=ANY(p_reports) ORDER BY c.id FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM unnest(p_reports) AS rid(id)
    LEFT JOIN public.complaints c ON c.id = rid.id
    WHERE c.id IS NULL OR c.status IN ('under_review','resolved','rejected') OR (
      c.assigned_department_id = p_department
      OR p_department = ANY(coalesce(c.assigned_department_ids, ARRAY[]::text[]))
    ) IS NOT TRUE
  ) THEN
    RAISE EXCEPTION 'One or more reports are outside this department' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing
  FROM public.department_work_orders
  WHERE department_id = p_department AND anchor_complaint_id = p_anchor
  FOR UPDATE;

  IF FOUND THEN
    RAISE EXCEPTION 'Work order % already exists for this anchor report. Use append-only attachment instead of resetting links.', v_existing.id
      USING ERRCODE = '23505';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.department_work_order_reports r
    WHERE r.department_id = p_department
      AND r.complaint_id = ANY(p_reports)
  ) THEN
    RAISE EXCEPTION 'One or more complaints are already linked to an active work order in this department.'
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.department_work_orders(
    department_id, anchor_complaint_id, case_label, officer_id, assigned_by,
    instructions, assigned_at, original_due_at, due_at
  )
  VALUES (
    p_department, p_anchor, trim(p_case_label), p_officer, auth.uid(),
    trim(p_instructions), v_now, p_due, p_due
  )
  RETURNING id INTO v_id;

  INSERT INTO public.department_work_order_reports(order_id, complaint_id, department_id, attached_by, link_reason)
  SELECT v_id, x, p_department, auth.uid(), 'initial_assignment'
  FROM (SELECT DISTINCT unnest(p_reports) AS x) q;

  FOR target IN SELECT DISTINCT unnest(p_reports) ORDER BY 1 LOOP
    PERFORM public.v16_sync_complaint_to_work_order(p_department,target,'Field crew dispatched','فیلڈ عملہ تعینات','Complaint assigned to field work.','شکایت فیلڈ کارروائی کو تفویض کی گئی۔');
  END LOOP;

  INSERT INTO public.department_work_events(order_id, actor_id, event_type, detail)
  VALUES (v_id, auth.uid(), 'assigned', 'Assigned new work order');

  RETURN v_id;
END;
$function$;
CREATE OR REPLACE FUNCTION public.v16_detach_report_from_work_order(p_department text, p_order_id uuid, p_complaint_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_order public.department_work_orders%ROWTYPE;
  next_state text;
BEGIN
  IF NOT public.v1318_is_department_head(p_department) THEN
    RAISE EXCEPTION 'Department-head authorization required' USING ERRCODE = '42501';
  END IF;
  IF length(trim(coalesce(p_reason, ''))) < 12 THEN
    RAISE EXCEPTION 'Provide an audit reason of at least 12 characters to detach a mistaken link.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_order FROM public.department_work_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.department_id <> p_department THEN
    RAISE EXCEPTION 'Work order not found in this department.' USING ERRCODE = '42501';
  END IF;
  IF v_order.status NOT IN ('assigned','in_progress','returned') THEN
    RAISE EXCEPTION 'Cannot detach links after evidence submission or verification.' USING ERRCODE = '22023';
  END IF;
  IF v_order.anchor_complaint_id = p_complaint_id THEN
    RAISE EXCEPTION 'Cannot detach the anchor complaint of an existing work order.' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.department_work_order_reports
  WHERE order_id = p_order_id AND complaint_id = p_complaint_id AND department_id = p_department;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report link not found on this work order.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.complaint_issues SET status='accepted',updated_at=clock_timestamp()
  WHERE complaint_id=p_complaint_id AND department_id=p_department AND status='in_progress';
  next_state:=app_private.v55_recompute(p_complaint_id);

  INSERT INTO public.complaint_timeline_events (
    complaint_id, status, title, title_urdu, description, description_urdu, actor_role, actor_id
  ) VALUES (
    p_complaint_id,
    next_state,
    'Complaint Returned to Department Queue',
    'شکایت محکمہ کی فہرست میں واپس کر دی گئی',
    'A supervisor unlinked this report for separate field handling.',
    'سپروائزر نے علیحدہ کارروائی کے لیے اس شکایت کا ربط تبدیل کیا ہے۔',
    'department_staff',
    v_actor
  );

  INSERT INTO public.department_work_events(order_id, actor_id, event_type, detail)
  VALUES (p_order_id, v_actor, 'report_detached', left(trim(p_reason), 200));

  RETURN jsonb_build_object('success', true, 'orderId', p_order_id, 'complaintId', p_complaint_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.v1318_my_work_proofs(p_complaint uuid)
 RETURNS TABLE(order_id uuid, department_id text, storage_path text, submitted_at timestamp with time zone, distance_m numeric, location_result text, feedback text, order_status text, response_expires_at timestamp with time zone, can_respond boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS(
    SELECT 1 FROM public.complaints c WHERE c.id=p_complaint AND c.citizen_id=auth.uid()
  ) THEN RAISE EXCEPTION 'Complaint ownership required' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT o.id,o.department_id,e.storage_path,e.submitted_at,
    e.original_distance_m,e.location_result,f.verdict,CASE WHEN c.status='resolved' THEN 'verified' ELSE o.status END,
    CASE WHEN c.status='resolved' THEN e.decided_at ELSE o.reviewed_at END+interval '72 hours',
    (o.status='verified' AND now()<=o.reviewed_at+interval '72 hours'
      AND c.status NOT IN ('resolved','rejected') AND f.verdict IS NULL)
    FROM public.department_work_order_reports r
    JOIN public.department_work_orders o ON o.id=r.order_id
    JOIN public.department_work_evidence e ON e.order_id=o.id AND e.decision='approved'
    JOIN public.complaints c ON c.id=r.complaint_id
    LEFT JOIN public.department_work_feedback f ON f.evidence_id=e.id AND f.complaint_id=p_complaint
    WHERE r.complaint_id=p_complaint AND e.id=(
      SELECT latest.id FROM public.department_work_evidence latest
      WHERE latest.order_id=o.id AND latest.decision='approved'
      AND (c.status<>'resolved' OR coalesce(latest.decided_at,latest.submitted_at)<=coalesce((SELECT min(t.created_at) FROM public.complaint_timeline_events t WHERE t.complaint_id=c.id AND t.status='resolved'),c.updated_at))
      ORDER BY latest.submitted_at DESC,latest.id LIMIT 1
    )
    ORDER BY e.submitted_at DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.v14_my_work_proofs(p_complaint uuid)
 RETURNS TABLE(order_id uuid, department_id text, storage_path text, before_storage_path text, submitted_at timestamp with time zone, distance_m numeric, location_result text, feedback text, order_status text, response_expires_at timestamp with time zone, can_respond boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS(
    SELECT 1 FROM public.complaints c WHERE c.id = p_complaint AND c.citizen_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Complaint ownership required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT
    o.id, o.department_id, e.storage_path, e.before_storage_path, e.submitted_at,
    e.original_distance_m, e.location_result, f.verdict,CASE WHEN c.status='resolved' THEN 'verified' ELSE o.status END,
    CASE WHEN c.status='resolved' THEN e.decided_at ELSE o.reviewed_at END+interval '72 hours',
    (o.status = 'verified' AND now() <= o.reviewed_at + interval '72 hours'
      AND c.status NOT IN ('resolved','rejected') AND f.verdict IS NULL)
    FROM public.department_work_order_reports r
    JOIN public.department_work_orders o ON o.id = r.order_id
    JOIN public.department_work_evidence e ON e.order_id = o.id AND e.decision = 'approved'
    JOIN public.complaints c ON c.id = r.complaint_id
    LEFT JOIN public.department_work_feedback f ON f.evidence_id = e.id AND f.complaint_id = p_complaint
    WHERE r.complaint_id = p_complaint AND e.id = (
      SELECT latest.id FROM public.department_work_evidence latest
      WHERE latest.order_id=o.id AND latest.decision='approved'
      AND (c.status<>'resolved' OR coalesce(latest.decided_at,latest.submitted_at)<=coalesce((SELECT min(t.created_at) FROM public.complaint_timeline_events t WHERE t.complaint_id=c.id AND t.status='resolved'),c.updated_at))
      ORDER BY latest.submitted_at DESC,latest.id LIMIT 1
    )
    ORDER BY e.submitted_at DESC;
END;
$function$;

-- Receipt capability stays service-role only. A closed report retains its own approved evidence.
CREATE OR REPLACE FUNCTION public.v51_guest_approved_evidence(p_receipt text)
RETURNS TABLE(department_name text, reviewed_at timestamptz, storage_path text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT d.name,coalesce(e.decided_at,o.reviewed_at),e.storage_path
 FROM public.complaints c JOIN public.department_work_order_reports r ON r.complaint_id=c.id
 JOIN public.department_work_orders o ON o.id=r.order_id AND (o.status='verified' OR c.status='resolved')
 JOIN public.departments d ON d.id=o.department_id
 JOIN LATERAL (SELECT x.storage_path,x.decided_at FROM public.department_work_evidence x WHERE x.order_id=o.id AND x.decision='approved'
 AND (c.status<>'resolved' OR coalesce(x.decided_at,x.submitted_at)<=coalesce((SELECT min(t.created_at) FROM public.complaint_timeline_events t WHERE t.complaint_id=c.id AND t.status='resolved'),c.updated_at))
 ORDER BY x.submitted_at DESC,x.id LIMIT 1) e ON true
 WHERE p_receipt ~ '^[0-9]{24}$' AND c.guest_tracking_hash=encode(extensions.digest(p_receipt,'sha256'),'hex')
 AND NOT c.is_demonstration AND coalesce(e.decided_at,o.reviewed_at) IS NOT NULL
 ORDER BY coalesce(e.decided_at,o.reviewed_at) DESC LIMIT 20;
$$;
REVOKE ALL ON FUNCTION public.v51_guest_approved_evidence(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v51_guest_approved_evidence(text) TO service_role;
