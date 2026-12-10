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
 'reported',EXISTS(SELECT 1 FROM app_private.v39_overdue_reports x WHERE x.order_id=o.id AND x.complaint_id=p_complaint),
 'canReport',o.status IN ('assigned','in_progress','returned') AND now()>=coalesce(o.effective_deadline_at,o.due_at)+interval '48 hours'
 AND NOT EXISTS(SELECT 1 FROM app_private.v39_overdue_reports x WHERE x.order_id=o.id AND x.complaint_id=p_complaint)) ORDER BY o.assigned_at),'[]'::jsonb) INTO result
 FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=p_complaint;
 RETURN result;
END $function$
;
CREATE OR REPLACE FUNCTION app_private.v42_citizen_progress(p_complaint uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE c public.complaints%ROWTYPE; labels text[]; issues jsonb; work jsonb; updates jsonb; stage text; display text; category text; routed_at timestamptz;
BEGIN
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint AND NOT is_demonstration LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('found',false); END IF;
 labels:=CASE WHEN c.status IN ('submitted','under_review') THEN '{}'::text[] WHEN cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))>0 THEN c.assigned_department_ids WHEN c.assigned_department_id IS NOT NULL THEN ARRAY[c.assigned_department_id] ELSE '{}'::text[] END;
 SELECT coalesce(jsonb_agg(jsonb_build_object('department_id',d.id,'department_name',d.name,'status',coalesce(i.status,'assigned'),'display_status',CASE coalesce(i.status,'assigned') WHEN 'in_progress' THEN 'Assigned to field officer' WHEN 'completed' THEN 'Department work verified' WHEN 'resolved' THEN 'Resolved' WHEN 'rejected' THEN 'Closed after review' ELSE 'Sent to department' END) ORDER BY d.id),'[]'::jsonb)
 INTO issues FROM public.departments d LEFT JOIN LATERAL(SELECT status FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=d.id ORDER BY i.updated_at DESC NULLS LAST LIMIT 1)i ON true WHERE d.id=ANY(labels);
 SELECT coalesce(jsonb_agg(jsonb_build_object('department',o.department_id,'assignedAt',o.assigned_at,'originalDeadline',o.original_due_at,'deadlineHistory',coalesce((SELECT jsonb_agg(jsonb_build_object('previous',h.previous_deadline,'revised',h.extended_deadline,'at',h.authorized_at) ORDER BY h.authorized_at) FROM public.work_order_deadline_history h WHERE h.order_id=o.id),'[]'::jsonb),'deadline',coalesce(o.effective_deadline_at,o.due_at),'status',o.status,'serverNow',now()) ORDER BY o.assigned_at),'[]'::jsonb)
 INTO work FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=c.id AND o.department_id=ANY(labels);
 stage:=c.status;
 display:=CASE stage WHEN 'under_review' THEN 'Under review' WHEN 'submitted' THEN 'Complaint received' WHEN 'assigned' THEN 'Sent to department' WHEN 'accepted' THEN 'Department received complaint' WHEN 'in_progress' THEN 'Assigned to field officer' WHEN 'partly_resolved' THEN 'Partially resolved' WHEN 'resolved' THEN 'Resolved' WHEN 'rejected' THEN 'Closed after review' ELSE 'Complaint received' END;
 SELECT name INTO category FROM public.departments WHERE id=labels[1];
 SELECT coalesce(jsonb_agg(jsonb_build_object('status',e.status,'at',e.at,'message',e.message,'department',e.department) ORDER BY e.at,e.status),'[]'::jsonb) INTO updates FROM (
 SELECT DISTINCT status,at,message,department FROM (
 SELECT 'submitted'::text status,c.created_at at,'Complaint received'::text message,NULL::text department
 UNION ALL
 SELECT t.status::text,t.created_at,CASE t.status WHEN 'under_review' THEN 'Complaint under review' WHEN 'assigned' THEN 'Sent to responsible department' WHEN 'accepted' THEN 'Department accepted complaint' WHEN 'in_progress' THEN 'Department action recorded' WHEN 'partly_resolved' THEN 'Partially resolved' WHEN 'resolved' THEN 'Complaint resolved' WHEN 'rejected' THEN 'Complaint rejected' END,NULL::text FROM public.complaint_timeline_events t WHERE t.complaint_id=c.id AND t.status IN ('under_review','assigned','accepted','in_progress','partly_resolved','resolved','rejected') AND (t.status NOT IN ('assigned','accepted','in_progress') OR cardinality(labels)>0)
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
 ) recorded WHERE at IS NOT NULL
 ) e;
 RETURN jsonb_build_object('found',true,'public_status',stage,'display_status',display,'public_category',coalesce(category,'Municipal Services'),'submitted_at',c.created_at,'updated_at',c.updated_at,'public_updates',updates,'is_multilabel',cardinality(labels)>1,'public_issues',issues,'public_work',work);
END $function$
;