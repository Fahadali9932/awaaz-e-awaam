-- Public tracking uses the existing private 24-digit receipt hash.
-- No raw text, citizen identifiers, work order IDs, staff identities, coordinates or notes.
CREATE OR REPLACE FUNCTION public.get_guest_complaint_status(p_tracking_hash text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.complaints%ROWTYPE; labels text[]; issues jsonb; work jsonb; updates jsonb; stage text; display text; category text; routed_at timestamptz;
BEGIN
 IF p_tracking_hash IS NULL OR trim(p_tracking_hash)!~*'^[0-9a-f]{64}$' THEN RETURN jsonb_build_object('found',false); END IF;
 SELECT * INTO c FROM public.complaints WHERE guest_tracking_hash=lower(trim(p_tracking_hash)) AND NOT is_demonstration LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('found',false); END IF;
 labels:=CASE WHEN c.status IN ('submitted','under_review') THEN '{}'::text[] WHEN cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))>0 THEN c.assigned_department_ids WHEN c.assigned_department_id IS NOT NULL THEN ARRAY[c.assigned_department_id] ELSE '{}'::text[] END;
 SELECT coalesce(jsonb_agg(jsonb_build_object('department_id',d.id,'department_name',d.name,'status',coalesce(i.status,'assigned'),'display_status',CASE coalesce(i.status,'assigned') WHEN 'in_progress' THEN 'Assigned to field officer' WHEN 'completed' THEN 'Department work verified' WHEN 'resolved' THEN 'Resolved' WHEN 'rejected' THEN 'Closed after review' ELSE 'Sent to department' END) ORDER BY d.id),'[]'::jsonb)
 INTO issues FROM public.departments d LEFT JOIN LATERAL(SELECT status FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=d.id ORDER BY i.updated_at DESC NULLS LAST LIMIT 1)i ON true WHERE d.id=ANY(labels);
 SELECT coalesce(jsonb_agg(jsonb_build_object('department',o.department_id,'assignedAt',o.assigned_at,'deadline',coalesce(o.effective_deadline_at,o.due_at),'status',o.status,'serverNow',now()) ORDER BY o.assigned_at),'[]'::jsonb)
 INTO work FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=c.id AND o.department_id=ANY(labels);
 stage:=CASE WHEN c.status='under_review' THEN 'submitted' ELSE c.status END;
 display:=CASE stage WHEN 'submitted' THEN 'Complaint received' WHEN 'assigned' THEN 'Sent to department' WHEN 'accepted' THEN 'Department received complaint' WHEN 'in_progress' THEN 'Assigned to field officer' WHEN 'partly_resolved' THEN 'Partially resolved' WHEN 'resolved' THEN 'Resolved' WHEN 'rejected' THEN 'Closed after review' ELSE 'Complaint received' END;
 SELECT name INTO category FROM public.departments WHERE id=labels[1];
 updates:=jsonb_build_array(jsonb_build_object('status','submitted','at',c.created_at,'message','We received your complaint.'));
 SELECT min(created_at) INTO routed_at FROM public.complaint_timeline_events WHERE complaint_id=c.id AND status='assigned';
 IF cardinality(labels)>0 AND routed_at IS NOT NULL THEN updates:=updates||jsonb_build_object('status','assigned','at',routed_at,'message','Sent to the responsible department(s).'); END IF;
 RETURN jsonb_build_object('found',true,'public_status',stage,'display_status',display,'public_category',coalesce(category,'Municipal Services'),'submitted_at',c.created_at,'updated_at',c.updated_at,'public_updates',updates,'is_multilabel',cardinality(labels)>1,'public_issues',issues,'public_work',work);
END $$;
REVOKE ALL ON FUNCTION public.get_guest_complaint_status(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_guest_complaint_status(text) TO anon,authenticated;
