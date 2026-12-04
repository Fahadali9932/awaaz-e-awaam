-- Dedicated administrator triage for initially unassigned complaints.
-- Only human-confirmed labels are saved; no automatic model changes.
CREATE TABLE app_private.v37_routing_decisions (
 complaint_id uuid PRIMARY KEY REFERENCES public.complaints(id) ON DELETE CASCADE,
 reviewed_by uuid NOT NULL,
 predicted_department text,
 model_confidence numeric,
 confirmed_departments text[] NOT NULL CHECK(cardinality(confirmed_departments) BETWEEN 1 AND 2),
 reason_code text NOT NULL,
 reviewed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE app_private.v37_routing_decisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.v37_routing_decisions FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION app_private.v37_require_admin() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR NOT public.is_main_admin(actor)
 OR NOT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.user_id=actor AND s.id::text=auth.jwt()->>'session_id' AND s.aal::text='aal2' AND (s.not_after IS NULL OR s.not_after>now()))
 THEN RAISE EXCEPTION 'Administrator authorization required' USING ERRCODE='42501'; END IF;
 RETURN actor;
END $$;
REVOKE ALL ON FUNCTION app_private.v37_require_admin() FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION app_private.v37_privacy_hold(p_text text,p_flags jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(trim(p_text),'') IN ('','Complaint pending privacy review.')
 OR coalesce(p_flags->>'uncertainRedaction','false')='true'
 OR coalesce(p_flags->>'safetyHazard','false')='true'
 OR coalesce(p_flags#>>'{multi_department_routing,review_reason}','')='PRIVACY_REVIEW_REQUIRED';
$$;
REVOKE ALL ON FUNCTION app_private.v37_privacy_hold(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION app_private.v37_safe_text(p_text text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT regexp_replace(regexp_replace(regexp_replace(coalesce(p_text,''),'[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}','[EMAIL REDACTED]','gi'),'\m[0-9]{5}-?[0-9]{7}-?[0-9]\M','[CNIC REDACTED]','g'),'\m03[0-9]{2}[-. ]?[0-9]{7}\M','[PHONE REDACTED]','g');
$$;
REVOKE ALL ON FUNCTION app_private.v37_safe_text(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.v37_unclassified_queue(p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM app_private.v37_require_admin();
 IF p_offset IS NULL OR p_offset<0 THEN RAISE EXCEPTION 'Invalid page'; END IF;
 WITH pending AS (
 SELECT c.* FROM public.complaints c WHERE c.status='under_review' AND c.assigned_department_id IS NULL
 AND cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))=0 AND NOT c.is_demonstration
 AND NOT EXISTS(SELECT 1 FROM public.ai_classification_reviews r WHERE r.complaint_id=c.id AND r.status='pending')
 ), page AS (SELECT * FROM pending ORDER BY has_hazard DESC NULLS LAST,created_at,id LIMIT 50 OFFSET p_offset)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM pending),
 'verifiedCount',(SELECT count(*) FROM app_private.v37_routing_decisions),
 'departments',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'name',d.name) ORDER BY d.name) FROM public.departments d WHERE d.is_active),'[]'::jsonb),
 'items',coalesce((SELECT jsonb_agg(jsonb_build_object(
 'id',c.id,'referenceNumber',c.reference_number,'createdAt',c.created_at,'hazard',coalesce(c.has_hazard,false),
 'privacyHold',app_private.v37_privacy_hold(c.sanitized_description,c.redaction_flags),
 'text',CASE WHEN app_private.v37_privacy_hold(c.sanitized_description,c.redaction_flags) THEN 'Complaint pending privacy review.' ELSE app_private.v37_safe_text(c.sanitized_description) END,
 'predictedDepartment',c.predicted_department_id,'confidence',c.prediction_confidence,
 'candidates',coalesce((SELECT jsonb_agg(d.id ORDER BY d.id) FROM public.departments d WHERE d.is_active AND jsonb_typeof(c.redaction_flags#>'{multi_department_routing,departments}')='array' AND (c.redaction_flags#>'{multi_department_routing,departments}') ? d.id),'[]'::jsonb),
 'reason',CASE WHEN app_private.v37_privacy_hold(c.sanitized_description,c.redaction_flags) THEN 'PRIVACY_REVIEW_REQUIRED' ELSE left(regexp_replace(coalesce(c.redaction_flags#>>'{multi_department_routing,review_reason}','ROUTING_REVIEW_REQUIRED'),'[^A-Z0-9_]','','g'),80) END
 ) ORDER BY c.has_hazard DESC NULLS LAST,c.created_at,c.id) FROM page c),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.v37_assign_unclassified(p_complaint uuid,p_departments text[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=app_private.v37_require_admin(); c public.complaints%ROWTYPE; labels text[]; dept text;
BEGIN
 SELECT array_agg(DISTINCT x ORDER BY x) INTO labels FROM unnest(p_departments) x WHERE x IS NOT NULL;
 IF coalesce(cardinality(labels),0) NOT BETWEEN 1 AND 2 OR cardinality(p_departments) IS DISTINCT FROM cardinality(labels)
 OR EXISTS(SELECT 1 FROM unnest(labels) x WHERE NOT EXISTS(SELECT 1 FROM public.departments d WHERE d.id=x AND d.is_active))
 THEN RAISE EXCEPTION 'Select one or two unique active departments'; END IF;
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint FOR UPDATE;
 IF NOT FOUND OR c.status<>'under_review' OR c.assigned_department_id IS NOT NULL OR cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))<>0 OR c.is_demonstration
 OR EXISTS(SELECT 1 FROM public.ai_classification_reviews r WHERE r.complaint_id=c.id AND r.status='pending')
 THEN RAISE EXCEPTION 'Complaint is no longer available for initial routing'; END IF;
 IF app_private.v37_privacy_hold(c.sanitized_description,c.redaction_flags) THEN RAISE EXCEPTION 'Privacy review must be completed before assignment'; END IF;
 IF EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.status NOT IN ('under_review','assigned','rejected'))
 THEN RAISE EXCEPTION 'Complaint already has operational work'; END IF;
 UPDATE public.complaints SET status='assigned',assigned_department_id=labels[1],assigned_department_ids=labels,is_multilabel=cardinality(labels)>1,is_reviewed_by_admin=true,redaction_needs_review=false,updated_at=now() WHERE id=c.id;
 UPDATE public.complaint_issues SET status='rejected',updated_at=now() WHERE complaint_id=c.id AND status IN ('under_review','assigned');
 FOREACH dept IN ARRAY labels LOOP
 INSERT INTO public.complaint_issues(complaint_id,department_id,issue_type,evidence_span,confidence,status)
 VALUES(c.id,dept,'human_verified_initial_routing',app_private.v37_safe_text(c.sanitized_description),1,'assigned');
 END LOOP;
 INSERT INTO app_private.v37_routing_decisions(complaint_id,reviewed_by,predicted_department,model_confidence,confirmed_departments,reason_code)
 VALUES(c.id,actor,c.predicted_department_id,c.prediction_confidence,labels,left(regexp_replace(coalesce(c.redaction_flags#>>'{multi_department_routing,review_reason}','ROUTING_REVIEW_REQUIRED'),'[^A-Z0-9_]','','g'),80));
 INSERT INTO public.complaint_timeline_events(complaint_id,status,title,title_urdu,description,description_urdu,actor_role,actor_id)
 VALUES(c.id,'assigned','Department assigned after manual review','دستی جائزے کے بعد محکمہ تفویض','An administrator verified the responsible department(s).','منتظم نے متعلقہ محکموں کی تصدیق کر دی۔','main_admin',actor);
 INSERT INTO public.complaint_audit_logs(complaint_id,actor_user_id,action,previous_state,new_state)
 VALUES(c.id,actor,'human_verified_initial_routing',jsonb_build_object('status','under_review'),jsonb_build_object('status','assigned','departments',labels));
 RETURN jsonb_build_object('success',true,'assignedDepartments',labels);
END $$;
REVOKE ALL ON FUNCTION public.v37_unclassified_queue(integer),public.v37_assign_unclassified(uuid,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v37_unclassified_queue(integer),public.v37_assign_unclassified(uuid,text[]) TO authenticated;
