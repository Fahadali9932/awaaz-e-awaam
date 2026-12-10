ALTER TABLE app_private.v39_overdue_reports ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'legacy' CHECK(review_status IN ('pending','approved','dismissed','legacy'));
ALTER TABLE app_private.v39_overdue_reports ADD COLUMN IF NOT EXISTS decision_note text;
ALTER TABLE app_private.v39_overdue_reports ADD COLUMN IF NOT EXISTS decided_at timestamptz;
ALTER TABLE app_private.v39_overdue_reports ADD COLUMN IF NOT EXISTS decided_by uuid;
ALTER TABLE app_private.v39_overdue_reports ALTER COLUMN review_status SET DEFAULT 'pending';
CREATE OR REPLACE FUNCTION public.v39_report_overdue_officer(p_complaint uuid, p_order uuid, p_rating integer, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); o public.department_work_orders%ROWTYPE; report_id uuid;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=p_complaint AND citizen_id=actor AND NOT is_demonstration)
 THEN RAISE EXCEPTION 'Complaint owner required' USING ERRCODE='42501'; END IF;
 IF p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 OR coalesce(length(trim(p_note)),0) NOT BETWEEN 5 AND 1000 THEN RAISE EXCEPTION 'Rating and report required'; END IF;
 SELECT * INTO o FROM public.department_work_orders WHERE id=p_order FOR UPDATE;
 IF NOT FOUND OR o.status NOT IN ('assigned','in_progress','returned') OR now()<coalesce(o.effective_deadline_at,o.due_at)+interval '48 hours'
 OR NOT EXISTS(SELECT 1 FROM public.department_work_order_reports WHERE order_id=o.id AND complaint_id=p_complaint)
 THEN RAISE EXCEPTION 'Report not eligible'; END IF;
 INSERT INTO app_private.v39_overdue_reports(order_id,complaint_id,citizen_id,officer_id,department_id,rating,note)
 VALUES(o.id,p_complaint,actor,o.officer_id,o.department_id,p_rating,app_private.v37_safe_text(trim(p_note)))
 ON CONFLICT(order_id,complaint_id) DO NOTHING RETURNING id INTO report_id;
 IF report_id IS NULL THEN RETURN jsonb_build_object('success',true,'alreadyReported',true); END IF;
 INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type)
 SELECT m.user_id,o.department_id,'Overdue officer report','A citizen reported an overdue assignment.','warning'
 FROM public.department_memberships m WHERE m.department_id=o.department_id AND m.staff_role='head' AND m.status='active';
 RETURN jsonb_build_object('success',true);
END $function$
;
CREATE OR REPLACE FUNCTION public.v39_hod_overdue_reports(p_department text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
 PERFORM app_private.v38_require_head(p_department);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'referenceNumber',c.reference_number,'officerId',r.officer_id,'officerName',coalesce(p.full_name,'Officer'),'rating',r.rating,'note',r.note,'createdAt',r.created_at,'reviewStatus',r.review_status,'decisionNote',r.decision_note,'decisionAt',r.decided_at) ORDER BY r.created_at DESC),'[]'::jsonb)
 INTO result FROM app_private.v39_overdue_reports r JOIN public.complaints c ON c.id=r.complaint_id LEFT JOIN public.profiles p ON p.id=r.officer_id WHERE r.department_id=p_department;
 RETURN result;
END $function$
;
CREATE OR REPLACE FUNCTION public.v39_citizen_work_status(p_complaint uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); result jsonb;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=p_complaint AND citizen_id=actor AND NOT is_demonstration)
 THEN RAISE EXCEPTION 'Complaint owner required' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('orderId',o.id,'department',o.department_id,'assignedAt',o.assigned_at,
 'originalDeadline',o.original_due_at,'deadlineHistory',coalesce((SELECT jsonb_agg(jsonb_build_object('previous',h.previous_deadline,'revised',h.extended_deadline,'at',h.authorized_at) ORDER BY h.authorized_at) FROM public.work_order_deadline_history h WHERE h.order_id=o.id),'[]'::jsonb),'deadline',coalesce(o.effective_deadline_at,o.due_at),'status',o.status,'serverNow',now(),
 'reportStatus',(SELECT x.review_status FROM app_private.v39_overdue_reports x WHERE x.order_id=o.id AND x.complaint_id=p_complaint),'decisionNote',(SELECT x.decision_note FROM app_private.v39_overdue_reports x WHERE x.order_id=o.id AND x.complaint_id=p_complaint),
 'reported',EXISTS(SELECT 1 FROM app_private.v39_overdue_reports x WHERE x.order_id=o.id AND x.complaint_id=p_complaint),
 'canReport',o.status IN ('assigned','in_progress','returned') AND now()>=coalesce(o.effective_deadline_at,o.due_at)+interval '48 hours'
 AND NOT EXISTS(SELECT 1 FROM app_private.v39_overdue_reports x WHERE x.order_id=o.id AND x.complaint_id=p_complaint)) ORDER BY o.assigned_at),'[]'::jsonb) INTO result
 FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=p_complaint;
 RETURN result;
END $function$
;

CREATE OR REPLACE FUNCTION public.v46_review_overdue_report(p_report uuid,p_approve boolean,p_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r app_private.v39_overdue_reports%ROWTYPE; safe_note text;
BEGIN
 SELECT * INTO r FROM app_private.v39_overdue_reports WHERE id=p_report FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Report unavailable' USING ERRCODE='42501';END IF;
 PERFORM app_private.v38_require_head(r.department_id);
 IF p_approve IS NULL OR coalesce(length(trim(p_note)),0) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Decision reason required'; END IF;
 IF r.review_status<>'pending' THEN RAISE EXCEPTION 'Report already reviewed'; END IF;
 safe_note:=app_private.v37_safe_text(trim(p_note));
 UPDATE app_private.v39_overdue_reports SET review_status=CASE WHEN p_approve THEN 'approved' ELSE 'dismissed' END,decision_note=safe_note,decided_at=clock_timestamp(),decided_by=auth.uid() WHERE id=r.id;
 IF p_approve THEN INSERT INTO public.officer_ranking_events(officer_id,order_id,department_id,event_type,points_delta,notes) VALUES(r.officer_id,r.order_id,r.department_id,'overdue_citizen_report',-(6-r.rating)*2,'Overdue service report confirmed by department') ON CONFLICT(order_id,event_type) DO NOTHING; END IF;
 INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type) VALUES(r.officer_id,r.department_id,CASE WHEN p_approve THEN 'Overdue report confirmed' ELSE 'Overdue report dismissed' END,CASE WHEN p_approve THEN 'The department confirmed a citizen overdue service report.' ELSE 'The department dismissed a citizen overdue service report.' END,'warning');
 RETURN jsonb_build_object('success',true,'status',CASE WHEN p_approve THEN 'approved' ELSE 'dismissed' END);
END $$;
REVOKE ALL ON FUNCTION public.v46_review_overdue_report(uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v46_review_overdue_report(uuid,boolean,text) TO authenticated;
