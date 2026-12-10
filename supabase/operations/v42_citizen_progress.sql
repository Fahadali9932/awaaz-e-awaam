-- Public tracking uses the existing private 24-digit receipt hash.
-- No raw text, citizen identifiers, work order IDs, staff identities, coordinates or notes.
CREATE OR REPLACE FUNCTION app_private.v42_citizen_progress(p_complaint uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.complaints%ROWTYPE; labels text[]; issues jsonb; work jsonb; updates jsonb; stage text; display text; category text; routed_at timestamptz;
BEGIN
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint AND NOT is_demonstration LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('found',false); END IF;
 labels:=CASE WHEN c.status IN ('submitted','under_review') THEN '{}'::text[] WHEN cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))>0 THEN c.assigned_department_ids WHEN c.assigned_department_id IS NOT NULL THEN ARRAY[c.assigned_department_id] ELSE '{}'::text[] END;
 SELECT coalesce(jsonb_agg(jsonb_build_object('department_id',d.id,'department_name',d.name,'status',coalesce(i.status,'assigned'),'display_status',CASE coalesce(i.status,'assigned') WHEN 'in_progress' THEN 'Assigned to field officer' WHEN 'completed' THEN 'Department work verified' WHEN 'resolved' THEN 'Resolved' WHEN 'rejected' THEN 'Closed after review' ELSE 'Sent to department' END) ORDER BY d.id),'[]'::jsonb)
 INTO issues FROM public.departments d LEFT JOIN LATERAL(SELECT status FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=d.id ORDER BY i.updated_at DESC NULLS LAST LIMIT 1)i ON true WHERE d.id=ANY(labels);
 SELECT coalesce(jsonb_agg(jsonb_build_object('department',o.department_id,'assignedAt',o.assigned_at,'deadline',coalesce(o.effective_deadline_at,o.due_at),'status',o.status,'serverNow',now()) ORDER BY o.assigned_at),'[]'::jsonb)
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
 ) recorded WHERE at IS NOT NULL
 ) e;
 RETURN jsonb_build_object('found',true,'public_status',stage,'display_status',display,'public_category',coalesce(category,'Municipal Services'),'submitted_at',c.created_at,'updated_at',c.updated_at,'public_updates',updates,'is_multilabel',cardinality(labels)>1,'public_issues',issues,'public_work',work);
END $$;
REVOKE ALL ON FUNCTION app_private.v42_citizen_progress(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.get_guest_complaint_status(p_tracking_hash text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cid uuid;
BEGIN
 IF p_tracking_hash IS NULL OR trim(p_tracking_hash)!~*'^[0-9a-f]{64}$' THEN RETURN jsonb_build_object('found',false); END IF;
 SELECT id INTO cid FROM public.complaints WHERE guest_tracking_hash=lower(trim(p_tracking_hash)) AND NOT is_demonstration LIMIT 1;
 IF cid IS NULL THEN RETURN jsonb_build_object('found',false); END IF;
 RETURN app_private.v42_citizen_progress(cid);
END $$;
REVOKE ALL ON FUNCTION public.get_guest_complaint_status(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_guest_complaint_status(text) TO anon,authenticated;
CREATE OR REPLACE FUNCTION public.v42_owner_complaint_progress(p_complaint uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=p_complaint AND citizen_id=auth.uid() AND NOT is_demonstration) THEN RETURN jsonb_build_object('found',false); END IF;
 RETURN app_private.v42_citizen_progress(p_complaint);
END $$;
REVOKE ALL ON FUNCTION public.v42_owner_complaint_progress(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v42_owner_complaint_progress(uuid) TO authenticated;
