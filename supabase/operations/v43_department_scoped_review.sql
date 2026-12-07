-- KMC remains the clearinghouse. Other heads see only complaints that identify their department as a candidate.
CREATE OR REPLACE FUNCTION app_private.v43_can_review(p_department text,p_prediction text,p_flags jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(p_department='kmc' OR p_department=p_prediction OR (jsonb_typeof(p_flags#>'{multi_department_routing,departments}')='array' AND (p_flags#>'{multi_department_routing,departments}') ? p_department),false);
$$;
REVOKE ALL ON FUNCTION app_private.v43_can_review(text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
-- Transaction-scoped grants for initial routing through the pre-existing staff update trigger.
CREATE TABLE IF NOT EXISTS app_private.v43_route_authorizations(
 transaction_id bigint NOT NULL, complaint_id uuid NOT NULL, actor_id uuid NOT NULL, departments text[] NOT NULL,
 PRIMARY KEY(transaction_id,complaint_id,actor_id)
);
ALTER TABLE app_private.v43_route_authorizations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.v43_route_authorizations FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.v1318_staff_update_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  -- Only a pre-authorized, transaction-scoped initial routing operation may bypass the old-department check.
  IF OLD.status='under_review' AND NEW.status='assigned' AND OLD.assigned_department_id IS NULL
    AND cardinality(coalesce(OLD.assigned_department_ids,'{}'::text[]))=0
    AND EXISTS(SELECT 1 FROM app_private.v43_route_authorizations a
      WHERE a.transaction_id=txid_current() AND a.complaint_id=OLD.id AND a.actor_id=auth.uid()
        AND a.departments=NEW.assigned_department_ids AND NEW.assigned_department_id=a.departments[1])
  THEN RETURN NEW; END IF;
  IF public.is_main_admin(auth.uid()) AND NOT
    (NEW.status = 'resolved' AND OLD.status IS DISTINCT FROM 'resolved') THEN
    RETURN NEW;
  END IF;

  IF EXISTS (SELECT 1 FROM public.department_memberships m WHERE m.user_id = auth.uid()) THEN
    IF (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' THEN
      RAISE EXCEPTION 'Authenticator verification required for staff mutations' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.department_memberships m
      WHERE m.user_id = auth.uid()
        AND m.status = 'active'
        AND (m.staff_role <> 'officer' OR m.must_change_password = false)
        AND (
          (m.staff_role = 'head' AND (
            m.department_id = OLD.assigned_department_id
            OR m.department_id = ANY(coalesce(OLD.assigned_department_ids, ARRAY[]::text[]))
          ))
          OR (m.staff_role = 'officer' AND EXISTS (
            SELECT 1 FROM public.department_work_orders o
            JOIN public.department_work_order_reports r ON r.order_id = o.id
            WHERE o.officer_id = auth.uid() AND o.department_id = m.department_id AND r.complaint_id = OLD.id
          ))
        )
    ) THEN
      RAISE EXCEPTION 'Outside assigned work or passphrase change pending' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.status = 'resolved' AND OLD.status IS DISTINCT FROM 'resolved' THEN
    IF NOT public.is_main_admin(auth.uid()) AND NOT EXISTS (
      SELECT 1 FROM public.department_memberships m
      WHERE m.user_id = auth.uid() AND m.status = 'active' AND m.staff_role = 'head'
        AND m.department_id = OLD.assigned_department_id
    ) THEN
      RAISE EXCEPTION 'Only the primary department head may close verified reports'
        USING ERRCODE = '42501';
    END IF;
    IF NOT public.v1318_resolution_ready(OLD.id) THEN
      RAISE EXCEPTION 'Verified evidence and citizen confirmation, or a documented 72-hour head review, are required before closure'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
-- Both transfer and flag decisions can legitimately leave another department partly resolved.
ALTER TABLE public.complaint_timeline_events DROP CONSTRAINT IF EXISTS complaint_timeline_events_status_check;
ALTER TABLE public.complaint_timeline_events ADD CONSTRAINT complaint_timeline_events_status_check
 CHECK(status IN ('submitted','under_review','assigned','accepted','in_progress','partly_resolved','resolved','rejected'));

CREATE OR REPLACE FUNCTION public.v43_hod_routing_queue(p_department text,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM app_private.v38_require_head(p_department);
 IF p_offset IS NULL OR p_offset<0 THEN RAISE EXCEPTION 'Invalid page'; END IF;
 WITH pending AS (
 SELECT c.id,c.reference_number,c.created_at,c.sanitized_description,c.has_hazard
 FROM public.complaints c WHERE c.status='under_review' AND c.assigned_department_id IS NULL
 AND cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))=0 AND NOT c.is_demonstration
 AND app_private.v43_can_review(p_department,c.predicted_department_id,c.redaction_flags)
 AND NOT app_private.v37_privacy_hold(c.sanitized_description,c.redaction_flags)
 AND NOT EXISTS(SELECT 1 FROM public.ai_classification_reviews r WHERE r.complaint_id=c.id AND r.status='pending')
 ), page AS (SELECT * FROM pending ORDER BY has_hazard DESC NULLS LAST,created_at,id LIMIT 50 OFFSET p_offset)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM pending),
 'departments',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'name',d.name) ORDER BY d.name) FROM public.departments d WHERE d.is_active),'[]'::jsonb),
 'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'referenceNumber',c.reference_number,'createdAt',c.created_at,'text',app_private.v37_safe_text(c.sanitized_description)) ORDER BY c.has_hazard DESC NULLS LAST,c.created_at,c.id) FROM page c),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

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
 OR NOT app_private.v43_can_review(p_department,c.predicted_department_id,c.redaction_flags)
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

REVOKE ALL ON FUNCTION public.v43_hod_routing_queue(text,integer),public.v43_hod_route_complaint(text,uuid,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v43_hod_routing_queue(text,integer),public.v43_hod_route_complaint(text,uuid,text[]) TO authenticated;
