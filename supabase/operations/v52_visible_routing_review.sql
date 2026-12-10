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
 AND app_private.v43_can_review(p_department,c.predicted_department_id,c.redaction_flags)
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
 RETURN (SELECT count(*)::integer FROM public.complaints c WHERE c.status='under_review' AND c.assigned_department_id IS NULL AND cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))=0 AND NOT c.is_demonstration AND app_private.v43_can_review(p_department,c.predicted_department_id,c.redaction_flags));
END $$;
REVOKE ALL ON FUNCTION public.v52_hod_routing_queue(text,integer),public.v52_hod_review_count(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v52_hod_routing_queue(text,integer),public.v52_hod_review_count(text) TO authenticated;
