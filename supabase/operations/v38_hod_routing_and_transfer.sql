-- Release candidate only. Apply after isolated database security tests.
-- Preserve the admin queue and existing work orders; never expose original citizen text.
CREATE OR REPLACE FUNCTION app_private.v38_require_head(p_department text) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR p_department IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 OR NOT coalesce(public.v16_staff_operational_access(actor,p_department,'head'),false)
 OR NOT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.user_id=actor AND s.id::text=auth.jwt()->>'session_id' AND s.aal::text='aal2' AND (s.not_after IS NULL OR s.not_after>now()))
 THEN RAISE EXCEPTION 'Head authorization required' USING ERRCODE='42501'; END IF;
 RETURN actor;
END $$;
REVOKE ALL ON FUNCTION app_private.v38_require_head(text) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.v38_hod_routing_queue(p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM app_private.v38_require_head('kmc');
 IF p_offset IS NULL OR p_offset<0 THEN RAISE EXCEPTION 'Invalid page'; END IF;
 WITH pending AS (
 SELECT c.id,c.reference_number,c.created_at,c.sanitized_description,c.has_hazard
 FROM public.complaints c WHERE c.status='under_review' AND c.assigned_department_id IS NULL
 AND cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))=0 AND NOT c.is_demonstration
 AND NOT app_private.v37_privacy_hold(c.sanitized_description,c.redaction_flags)
 AND NOT EXISTS(SELECT 1 FROM public.ai_classification_reviews r WHERE r.complaint_id=c.id AND r.status='pending')
 ), page AS (SELECT * FROM pending ORDER BY has_hazard DESC NULLS LAST,created_at,id LIMIT 50 OFFSET p_offset)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM pending),
 'departments',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'name',d.name) ORDER BY d.name) FROM public.departments d WHERE d.is_active),'[]'::jsonb),
 'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'referenceNumber',c.reference_number,'createdAt',c.created_at,'text',app_private.v37_safe_text(c.sanitized_description)) ORDER BY c.has_hazard DESC NULLS LAST,c.created_at,c.id) FROM page c),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.v38_hod_route_complaint(p_complaint uuid,p_departments text[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=app_private.v38_require_head('kmc'); c public.complaints%ROWTYPE; labels text[]; dept text;
BEGIN
 SELECT array_agg(DISTINCT x ORDER BY x) INTO labels FROM unnest(p_departments) x WHERE x IS NOT NULL;
 IF coalesce(cardinality(labels),0) NOT BETWEEN 1 AND 2 OR cardinality(p_departments) IS DISTINCT FROM cardinality(labels)
 OR EXISTS(SELECT 1 FROM unnest(labels) x WHERE NOT EXISTS(SELECT 1 FROM public.departments d WHERE d.id=x AND d.is_active))
 THEN RAISE EXCEPTION 'Select one or two different active departments'; END IF;
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint FOR UPDATE;
 IF NOT FOUND OR c.status<>'under_review' OR c.assigned_department_id IS NOT NULL OR cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))<>0 OR c.is_demonstration
 OR app_private.v37_privacy_hold(c.sanitized_description,c.redaction_flags)
 OR EXISTS(SELECT 1 FROM public.ai_classification_reviews r WHERE r.complaint_id=c.id AND r.status='pending')
 OR EXISTS(SELECT 1 FROM public.department_work_order_reports r WHERE r.complaint_id=c.id)
 OR EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.status NOT IN ('under_review','assigned','rejected'))
 THEN RAISE EXCEPTION 'Complaint is not eligible for initial routing'; END IF;
 UPDATE public.complaints SET status='assigned',assigned_department_id=labels[1],assigned_department_ids=labels,is_multilabel=cardinality(labels)>1,is_reviewed_by_admin=true,redaction_needs_review=false,updated_at=now() WHERE id=c.id;
 UPDATE public.complaint_issues SET status='rejected',updated_at=now() WHERE complaint_id=c.id AND status IN ('under_review','assigned');
 FOREACH dept IN ARRAY labels LOOP
 INSERT INTO public.complaint_issues(complaint_id,department_id,issue_type,evidence_span,confidence,status)
 VALUES(c.id,dept,'human_verified_initial_routing',app_private.v37_safe_text(c.sanitized_description),1,'assigned');
 END LOOP;
 INSERT INTO app_private.v37_routing_decisions(complaint_id,reviewed_by,predicted_department,model_confidence,confirmed_departments,reason_code)
 VALUES(c.id,actor,c.predicted_department_id,c.prediction_confidence,labels,'HOD_ROUTING_REVIEW');
 INSERT INTO public.complaint_timeline_events(complaint_id,status,title,title_urdu,description,description_urdu,actor_role,actor_id)
 VALUES(c.id,'assigned','Sent to department','متعلقہ محکمے کو ارسال','Your complaint was sent to the responsible department(s).','آپ کی شکایت متعلقہ محکموں کو ارسال کر دی گئی ہے۔','department_staff',actor);
 INSERT INTO public.complaint_audit_logs(complaint_id,actor_user_id,action,previous_state,new_state)
 VALUES(c.id,actor,'hod_initial_routing',jsonb_build_object('status','under_review'),jsonb_build_object('status','assigned','departments',labels));
 RETURN jsonb_build_object('success',true,'assignedDepartments',labels);
END $$;

CREATE OR REPLACE FUNCTION public.v38_hod_transfer_complaint(p_complaint uuid,p_source text,p_target text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=app_private.v38_require_head(p_source); c public.complaints%ROWTYPE; old_labels text[]; labels text[];
BEGIN
 IF p_target IS NULL OR p_source=p_target OR coalesce(length(trim(p_reason)),0) NOT BETWEEN 5 AND 500
 OR NOT EXISTS(SELECT 1 FROM public.departments WHERE id=p_target AND is_active)
 THEN RAISE EXCEPTION 'Choose a different active department and enter a reason'; END IF;
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint FOR UPDATE;
 IF NOT FOUND OR c.is_demonstration OR c.status NOT IN ('submitted','assigned','accepted')
 OR app_private.v37_privacy_hold(c.sanitized_description,c.redaction_flags)
 OR EXISTS(SELECT 1 FROM public.ai_classification_reviews r WHERE r.complaint_id=c.id AND r.status='pending')
 THEN RAISE EXCEPTION 'Complaint cannot be transferred'; END IF;
 old_labels:=CASE WHEN cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))>0 THEN c.assigned_department_ids ELSE ARRAY[c.assigned_department_id] END;
 IF NOT coalesce(p_source=ANY(old_labels),false) OR coalesce(p_target=ANY(old_labels),false)
 OR EXISTS(SELECT 1 FROM public.department_work_order_reports r WHERE r.complaint_id=c.id)
 OR EXISTS(SELECT 1 FROM public.department_work_orders o WHERE o.anchor_complaint_id=c.id)
 OR EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.status NOT IN ('assigned','under_review','accepted','rejected'))
 THEN RAISE EXCEPTION 'Only complaints without dispatched work can be transferred; existing departments must be preserved'; END IF;
 SELECT array_agg(CASE WHEN x=p_source THEN p_target ELSE x END ORDER BY ord) INTO labels FROM unnest(old_labels) WITH ORDINALITY AS u(x,ord);
 IF cardinality(labels) NOT BETWEEN 1 AND 2 OR EXISTS(SELECT 1 FROM unnest(labels) x WHERE x IS NULL)
 THEN RAISE EXCEPTION 'Invalid department routing state'; END IF;
 UPDATE public.complaints SET assigned_department_id=labels[1],assigned_department_ids=labels,is_multilabel=cardinality(labels)>1,status='assigned',updated_at=now() WHERE id=c.id;
 UPDATE public.complaint_issues SET status='rejected',updated_at=now() WHERE complaint_id=c.id AND department_id=p_source AND status IN ('assigned','under_review','accepted');
 INSERT INTO public.complaint_issues(complaint_id,department_id,issue_type,evidence_span,status)
 VALUES(c.id,p_target,'human_verified_department_transfer',app_private.v37_safe_text(c.sanitized_description),'assigned');
 INSERT INTO public.complaint_timeline_events(complaint_id,status,title,title_urdu,description,description_urdu,actor_role,actor_id)
 VALUES(c.id,'assigned','Department routing updated','محکمہ تبدیل کیا گیا','Your complaint was redirected to the responsible department.','آپ کی شکایت متعلقہ محکمے کو منتقل کر دی گئی ہے۔','department_staff',actor);
 INSERT INTO public.complaint_audit_logs(complaint_id,actor_user_id,action,previous_state,new_state,details)
 VALUES(c.id,actor,'hod_department_transfer',jsonb_build_object('departments',old_labels,'status',c.status),jsonb_build_object('departments',labels,'status','assigned'),jsonb_build_object('reason',trim(p_reason),'source',p_source,'target',p_target));
 RETURN jsonb_build_object('success',true,'assignedDepartments',labels);
END $$;

REVOKE ALL ON FUNCTION public.v38_hod_routing_queue(integer),public.v38_hod_route_complaint(uuid,text[]),public.v38_hod_transfer_complaint(uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v38_hod_routing_queue(integer),public.v38_hod_route_complaint(uuid,text[]),public.v38_hod_transfer_complaint(uuid,text,text,text) TO authenticated;
