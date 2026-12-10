-- All authenticated department heads share the unassigned review queue. No private text or contact fields leave the server.
-- Preserve department-scoped review authorization. Show held records without private narratives.
CREATE OR REPLACE FUNCTION public.v52_hod_routing_queue(p_department text,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM app_private.v38_require_head(p_department);
 IF p_offset IS NULL OR p_offset<0 THEN RAISE EXCEPTION 'Invalid page'; END IF;
 WITH pending AS (
 SELECT c.id,c.reference_number,c.created_at,c.sanitized_description,c.has_hazard,
 CASE WHEN app_private.v37_privacy_hold(c.sanitized_description,c.redaction_flags) THEN 'privacy'
 WHEN EXISTS(SELECT 1 FROM public.ai_classification_reviews r WHERE r.complaint_id=c.id AND r.status='pending') THEN 'classification' ELSE NULL END AS hold
 FROM public.complaints c WHERE c.status='under_review' AND c.assigned_department_id IS NULL
 AND cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))=0 AND NOT c.is_demonstration

 ), page AS (SELECT * FROM pending ORDER BY (hold IS NOT NULL),has_hazard DESC NULLS LAST,created_at,id LIMIT 50 OFFSET p_offset)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM pending),
 'departments',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'name',d.name) ORDER BY d.name) FROM public.departments d WHERE d.is_active),'[]'::jsonb),
 'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'referenceNumber',c.reference_number,'createdAt',c.created_at,'hold',c.hold,'text',CASE WHEN c.hold='privacy' THEN 'Complaint pending privacy review.' WHEN c.hold='classification' THEN 'Complaint pending classification review.' ELSE app_private.v37_safe_text(c.sanitized_description) END) ORDER BY (c.hold IS NOT NULL),c.has_hazard DESC NULLS LAST,c.created_at,c.id) FROM page c),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION public.v52_hod_review_count(p_department text) RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM app_private.v38_require_head(p_department);
 RETURN (SELECT count(*)::integer FROM public.complaints c WHERE c.status='under_review' AND c.assigned_department_id IS NULL AND cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))=0 AND NOT c.is_demonstration);
END $$;
REVOKE ALL ON FUNCTION public.v52_hod_routing_queue(text,integer),public.v52_hod_review_count(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v52_hod_routing_queue(text,integer),public.v52_hod_review_count(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.v43_hod_route_complaint(p_department text,p_complaint uuid,p_departments text[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=app_private.v38_require_head(p_department); c public.complaints%ROWTYPE; labels text[]; dept text;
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
 INSERT INTO app_private.v43_route_authorizations(transaction_id,complaint_id,actor_id,departments)
 VALUES(txid_current(),c.id,actor,labels);
 UPDATE public.complaints SET status='assigned',assigned_department_id=labels[1],assigned_department_ids=labels,is_multilabel=cardinality(labels)>1,is_reviewed_by_admin=true,redaction_needs_review=false,updated_at=now() WHERE id=c.id;
 DELETE FROM app_private.v43_route_authorizations WHERE transaction_id=txid_current() AND complaint_id=c.id AND actor_id=actor;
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


-- Preserve fail-closed privacy for uncertain/unsafe or legacy callers. Routing uncertainty alone is not a redaction failure.
DO $migration$
DECLARE definition text; changed text;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO STRICT definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='submit_citizen_complaint';
 changed:=replace(definition,'IF p_redaction_needs_review IS TRUE
       OR coalesce(length(trim(p_sanitized_description)), 0) = 0',
 'IF (p_redaction_needs_review IS TRUE AND NOT coalesce(
       p_redaction_flags->>''uncertainRedaction''=''false'' AND p_redaction_flags->>''safetyHazard''=''false''
       AND jsonb_typeof(p_redaction_flags->''multi_department_routing'')=''object''
       AND coalesce(p_redaction_flags#>>''{multi_department_routing,review_reason}'','''')<>''PRIVACY_REVIEW_REQUIRED'',false))
       OR coalesce(length(trim(p_sanitized_description)), 0) = 0');
 IF changed=definition THEN RAISE EXCEPTION 'Intake definition did not match expected version'; END IF;
 EXECUTE changed;
END $migration$;

CREATE OR REPLACE FUNCTION public.v53_hod_can_prepare_review(p_department text,p_complaint uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM app_private.v38_require_head(p_department);
 RETURN EXISTS(SELECT 1 FROM public.complaints c WHERE c.id=p_complaint AND c.status='under_review' AND c.assigned_department_id IS NULL AND cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))=0 AND NOT c.is_demonstration);
END $$;
REVOKE ALL ON FUNCTION public.v53_hod_can_prepare_review(text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v53_hod_can_prepare_review(text,uuid) TO authenticated;
-- Only the server-side redactor can commit the recovered narrative. Compare the version and lock the row.
CREATE OR REPLACE FUNCTION public.v53_store_review_narrative(p_complaint uuid,p_updated_at timestamptz,p_text text,p_flags jsonb) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.complaints%ROWTYPE;
BEGIN
 IF coalesce(length(trim(p_text)),0)=0 OR length(p_text)>12000 OR p_text='Complaint pending privacy review.' OR p_flags->>'uncertainRedaction' IS DISTINCT FROM 'false' OR p_flags->>'safetyHazard' IS DISTINCT FROM 'false' THEN RETURN false; END IF;
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint FOR UPDATE;
 IF NOT FOUND OR c.status<>'under_review' OR c.assigned_department_id IS NOT NULL OR cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))<>0 OR c.is_demonstration OR c.updated_at IS DISTINCT FROM p_updated_at THEN RETURN false; END IF;
 IF NOT app_private.v37_privacy_hold(c.sanitized_description,c.redaction_flags) THEN RETURN false; END IF;
 UPDATE public.complaints SET sanitized_description=trim(p_text),description=trim(p_text),title='Complaint awaiting department referral',generated_heading='Complaint awaiting department referral',factual_summary=trim(p_text),
 redaction_flags=(coalesce(c.redaction_flags,'{}'::jsonb)||p_flags)||jsonb_build_object('multi_department_routing',coalesce(c.redaction_flags->'multi_department_routing','{}'::jsonb)||jsonb_build_object('review_reason',CASE WHEN c.redaction_flags#>>'{multi_department_routing,review_reason}'='PRIVACY_REVIEW_REQUIRED' THEN 'ROUTING_REVIEW_REQUIRED' ELSE coalesce(c.redaction_flags#>>'{multi_department_routing,review_reason}','ROUTING_REVIEW_REQUIRED') END)),
 updated_at=clock_timestamp() WHERE id=c.id;
 UPDATE public.complaint_issues SET evidence_span=trim(p_text),updated_at=clock_timestamp() WHERE complaint_id=c.id AND status='under_review';
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.v53_store_review_narrative(uuid,timestamptz,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v53_store_review_narrative(uuid,timestamptz,text,jsonb) TO service_role;
