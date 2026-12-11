-- V56C: require a live session on sensitive authenticated RLS paths and owner RPCs.
-- Does not change citizen ownership, officer assignment, or public receipt access.
CREATE OR REPLACE FUNCTION public.v56_session_active()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT app_private.v56_live_session(auth.uid(),NULL);
$$;
REVOKE ALL ON FUNCTION public.v56_session_active() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v56_session_active() TO authenticated;

-- Restrictive policies compose with existing permissive ownership and scope policies.
-- Never add a permissive grant here. The fixture omits some managed storage relations.
DO $$
DECLARE item text; schema_name text; table_name text;
BEGIN
 FOREACH item IN ARRAY ARRAY['public.access_audit_log','public.ai_classification_reviews','public.complaint_citizen_private','public.complaint_evidence','public.complaint_geo_points','public.complaint_issues','public.complaint_timeline_events','public.complaints','public.department_access_requests','public.department_memberships','public.department_work_closure_reviews','public.department_work_events','public.department_work_evidence','public.department_work_feedback','public.department_work_order_reports','public.department_work_orders','public.officer_activity_heartbeats','public.officer_profile_details','public.officer_ranking_events','public.officer_warnings','public.profiles','public.staff_notifications','public.work_order_deadline_history','storage.objects'] LOOP
  schema_name:=split_part(item,'.',1); table_name:=split_part(item,'.',2);
  IF to_regclass(item) IS NOT NULL THEN
   EXECUTE format('DROP POLICY IF EXISTS v56_require_live_session ON %I.%I',schema_name,table_name);
   EXECUTE format('CREATE POLICY v56_require_live_session ON %I.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.v56_session_active())) WITH CHECK ((SELECT public.v56_session_active()))',schema_name,table_name);
  END IF;
 END LOOP;
END $$;

-- Publicly callable legacy review method delegates to the latest privacy-safe path.
CREATE OR REPLACE FUNCTION public.staff_review_and_assign_complaint(p_complaint_id uuid,p_target_department_id text,p_notes text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM app_private.v38_require_head('kmc');
 IF p_target_department_id IS NULL OR length(coalesce(p_notes,''))>1000 THEN RAISE EXCEPTION 'Invalid review request' USING ERRCODE='22023'; END IF;
 result:=public.v43_hod_route_complaint('kmc',p_complaint_id,ARRAY[p_target_department_id]);
 RETURN jsonb_build_object('success',true,'complaintId',p_complaint_id,'assignedDepartment',p_target_department_id,'assignedDepartmentIds',result->'assignedDepartments','status','assigned');
END $$;
REVOKE ALL ON FUNCTION public.staff_review_and_assign_complaint(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.staff_review_and_assign_complaint(uuid,text,text) TO authenticated;

-- Privileged read results contain no credentials or private identifiers.
CREATE OR REPLACE FUNCTION public.v56_edge_request_quota(p_kind text,p_client_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE global_limit integer; client_limit integer;
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service authorization required' USING ERRCODE='42501'; END IF;
 IF p_client_hash IS NULL OR p_client_hash !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 CASE p_kind WHEN 'guest-proof' THEN global_limit:=120;client_limit:=20;
 WHEN 'citizen-photo' THEN global_limit:=60;client_limit:=10;
 WHEN 'staff-exchange' THEN global_limit:=120;client_limit:=20;
 ELSE RETURN false; END CASE;
 IF NOT app_private.v56_take_bucket('edge:'||p_kind||':global',global_limit,60) THEN RETURN false; END IF;
 IF random()<0.05 THEN
  DELETE FROM app_private.v56_request_limits q WHERE q.bucket IN (SELECT z.bucket FROM app_private.v56_request_limits z WHERE z.updated_at<now()-interval '2 days' ORDER BY z.updated_at LIMIT 200 FOR UPDATE SKIP LOCKED);
 END IF;
 RETURN app_private.v56_take_bucket('edge:'||p_kind||':'||p_client_hash,client_limit,60);
END $$;
REVOKE ALL ON FUNCTION public.v56_edge_request_quota(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v56_edge_request_quota(text,text) TO service_role;

-- Aggregate security telemetry contains no account IDs, tokens, IPs, receipts or content.
CREATE OR REPLACE FUNCTION public.v56_security_metrics()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' AND NOT public.is_main_admin(auth.uid()) THEN RAISE EXCEPTION 'Security audit authorization required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('sampledAt',clock_timestamp(),
 'recentQuotaBuckets',(SELECT count(*) FROM app_private.v56_request_limits WHERE updated_at>=now()-interval '15 minutes'),
 'guestGlobalHits',(SELECT coalesce(max(hits),0) FROM app_private.v56_request_limits WHERE bucket='guest:global:minute' AND updated_at>=now()-interval '1 minute'),
 'staffGlobalHits',(SELECT coalesce(max(hits),0) FROM app_private.v56_request_limits WHERE bucket='staff:global:minute' AND updated_at>=now()-interval '1 minute'),
 'recoverableStaffKeys',(SELECT count(*) FROM app_private.v31_officer_key_escrow),
 'invalidNarrativeAliases',(SELECT count(*) FROM public.complaints WHERE is_demonstration IS NOT TRUE AND (sanitized_description IS NULL OR description IS DISTINCT FROM sanitized_description)));
END $$;
REVOKE ALL ON FUNCTION public.v56_security_metrics() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v56_security_metrics() TO service_role,authenticated;

-- OWNER_RPC_DEFINITIONS
CREATE OR REPLACE FUNCTION public.claim_guest_complaint(p_reference_number text, p_claim_code_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_complaint public.complaints%ROWTYPE;
  v_quota public.auth_rate_limits%ROWTYPE;
  v_rate_key text;
  v_now timestamptz;
  v_failed integer;
  v_valid boolean := false;
  v_reference text := upper(trim(p_reference_number));
  v_digest text := lower(trim(p_claim_code_hash));
BEGIN
  IF NOT public.v56_session_active() THEN RAISE EXCEPTION 'Authentication required to claim complaints.' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user_id AND role = 'citizen') THEN
    RAISE EXCEPTION 'Only citizen accounts can claim complaints.';
  END IF;
  -- Serialize by the authenticated citizen, not by supplied reference or IP.
  -- UPSERT obtains a row lock even if a concurrent successful claim deletes it.
  v_rate_key := 'claim:' || v_user_id::text;
  INSERT INTO public.auth_rate_limits(identifier) VALUES(v_rate_key)
  ON CONFLICT(identifier) DO UPDATE SET identifier=EXCLUDED.identifier
  RETURNING * INTO v_quota;
  v_now:=clock_timestamp();

  IF v_quota.locked_until IS NOT NULL AND v_quota.locked_until>v_now THEN
    RETURN jsonb_build_object('success',false,'error',
      format('Too many failed claim attempts. Please wait %s seconds before trying again.',
        greatest(1,ceil(extract(epoch FROM v_quota.locked_until-v_now))::integer)));
  END IF;

  IF v_quota.locked_until IS NOT NULL OR v_quota.first_attempt_at <= v_now-interval '15 minutes' THEN
    UPDATE public.auth_rate_limits
    SET failed_attempts=0,first_attempt_at=v_now,last_attempt_at=v_now,locked_until=NULL
    WHERE identifier=v_rate_key RETURNING * INTO v_quota;
  END IF;

  IF v_quota.failed_attempts>=10 THEN
    UPDATE public.auth_rate_limits SET locked_until=v_now+interval '15 minutes' WHERE identifier=v_rate_key;
    RETURN jsonb_build_object('success',false,'error','Too many failed claim attempts. Please wait 900 seconds before trying again.');
  END IF;

  IF coalesce(length(v_reference),0)>0 AND v_digest IS NOT NULL AND v_digest ~ '^[0-9a-f]{64}$' THEN
    SELECT * INTO v_complaint FROM public.complaints WHERE reference_number=v_reference FOR UPDATE;
    IF FOUND AND v_complaint.citizen_id IS NULL AND v_complaint.claim_code_hash IS NOT NULL
      AND v_digest IS NOT DISTINCT FROM lower(v_complaint.claim_code_hash) THEN
      v_valid:=true;
    END IF;
  END IF;

  IF NOT v_valid THEN
    v_failed:=v_quota.failed_attempts+1;
    UPDATE public.auth_rate_limits SET failed_attempts=v_failed,last_attempt_at=v_now,
      locked_until=CASE WHEN v_failed>=10 THEN v_now+interval '15 minutes' ELSE NULL END
    WHERE identifier=v_rate_key;
    -- A structured rejection commits the quota update. Throwing would undo it.
    RETURN jsonb_build_object('success',false,'error','Invalid reference number or claim code.');
  END IF;

  UPDATE public.complaints
  SET citizen_id = v_user_id, claim_code_hash = NULL, claimed_at = now(), updated_at = now()
  WHERE id = v_complaint.id;
  DELETE FROM public.auth_rate_limits WHERE identifier=v_rate_key;

  INSERT INTO public.complaint_timeline_events (complaint_id, status, title, title_urdu, description, description_urdu, actor_role, actor_id)
  VALUES (v_complaint.id, v_complaint.status, 'Complaint Claimed', 'شکایت اکاؤنٹ سے منسلک ہو گئی', 'Complaint was securely claimed and linked to citizen account.', 'شکایت کامیابی سے شہری کے تصدیق شدہ اکاؤنٹ سے منسلک کر دی گئی ہے۔', 'citizen', v_user_id);

  RETURN jsonb_build_object('success', true, 'complaint_id', v_complaint.id, 'reference_number', v_reference);
END;
$function$;

CREATE OR REPLACE FUNCTION public.v44_link_tracking_receipt(p_tracking_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_complaint public.complaints%ROWTYPE;
  v_quota public.auth_rate_limits%ROWTYPE;
  v_rate_key text;
  v_now timestamptz;
  v_failed integer;
  v_valid boolean := false;
  v_digest text := lower(trim(p_tracking_hash));
BEGIN
  IF NOT public.v56_session_active() THEN RAISE EXCEPTION 'Authentication required to claim complaints.' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user_id AND role = 'citizen') THEN
    RAISE EXCEPTION 'Only citizen accounts can claim complaints.';
  END IF;
  -- Serialize by the authenticated citizen, not by supplied reference or IP.
  -- UPSERT obtains a row lock even if a concurrent successful claim deletes it.
  v_rate_key := 'claim:' || v_user_id::text;
  INSERT INTO public.auth_rate_limits(identifier) VALUES(v_rate_key)
  ON CONFLICT(identifier) DO UPDATE SET identifier=EXCLUDED.identifier
  RETURNING * INTO v_quota;
  v_now:=clock_timestamp();

  IF v_quota.locked_until IS NOT NULL AND v_quota.locked_until>v_now THEN
    RETURN jsonb_build_object('success',false,'error',
      format('Too many failed claim attempts. Please wait %s seconds before trying again.',
        greatest(1,ceil(extract(epoch FROM v_quota.locked_until-v_now))::integer)));
  END IF;

  IF v_quota.locked_until IS NOT NULL OR v_quota.first_attempt_at <= v_now-interval '15 minutes' THEN
    UPDATE public.auth_rate_limits
    SET failed_attempts=0,first_attempt_at=v_now,last_attempt_at=v_now,locked_until=NULL
    WHERE identifier=v_rate_key RETURNING * INTO v_quota;
  END IF;

  IF v_quota.failed_attempts>=10 THEN
    UPDATE public.auth_rate_limits SET locked_until=v_now+interval '15 minutes' WHERE identifier=v_rate_key;
    RETURN jsonb_build_object('success',false,'error','Too many failed claim attempts. Please wait 900 seconds before trying again.');
  END IF;

  IF v_digest IS NOT NULL AND v_digest ~ '^[0-9a-f]{64}$' THEN
    SELECT * INTO v_complaint FROM public.complaints WHERE guest_tracking_hash=v_digest AND NOT is_demonstration FOR UPDATE;
    IF FOUND AND v_complaint.citizen_id IS NULL THEN v_valid:=true; END IF;
  END IF;

  IF NOT v_valid THEN
    v_failed:=v_quota.failed_attempts+1;
    UPDATE public.auth_rate_limits SET failed_attempts=v_failed,last_attempt_at=v_now,
      locked_until=CASE WHEN v_failed>=10 THEN v_now+interval '15 minutes' ELSE NULL END
    WHERE identifier=v_rate_key;
    -- A structured rejection commits the quota update. Throwing would undo it.
    RETURN jsonb_build_object('success',false,'error','Unable to link complaint.');
  END IF;

  UPDATE public.complaints
  SET citizen_id = v_user_id, claim_code_hash = NULL, claimed_at = now(), updated_at = now()
  WHERE id = v_complaint.id;
  DELETE FROM public.auth_rate_limits WHERE identifier=v_rate_key;

  INSERT INTO public.complaint_timeline_events (complaint_id, status, title, title_urdu, description, description_urdu, actor_role, actor_id)
  VALUES (v_complaint.id, v_complaint.status, 'Complaint Claimed', 'شکایت اکاؤنٹ سے منسلک ہو گئی', 'Complaint was securely claimed and linked to citizen account.', 'شکایت کامیابی سے شہری کے تصدیق شدہ اکاؤنٹ سے منسلک کر دی گئی ہے۔', 'citizen', v_user_id);

  RETURN jsonb_build_object('success', true, 'complaint_id', v_complaint.id, 'reference_number', v_complaint.reference_number);
END;
$function$;

CREATE OR REPLACE FUNCTION public.v39_citizen_work_status(p_complaint uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); result jsonb;
BEGIN
 IF NOT public.v56_session_active() OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=p_complaint AND citizen_id=actor AND NOT is_demonstration)
 THEN RAISE EXCEPTION 'Complaint owner required' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('orderId',o.id,'department',o.department_id,'assignedAt',o.assigned_at,
 'originalDeadline',o.original_due_at,'deadlineHistory',coalesce((SELECT jsonb_agg(jsonb_build_object('previous',h.previous_deadline,'revised',h.extended_deadline,'at',h.authorized_at) ORDER BY h.authorized_at) FROM public.work_order_deadline_history h WHERE h.order_id=o.id),'[]'::jsonb),'deadline',coalesce(o.effective_deadline_at,o.due_at),'status',o.status,'serverNow',now(),
 'reportStatus',(SELECT x.review_status FROM app_private.v39_overdue_reports x WHERE x.order_id=o.id AND x.complaint_id=p_complaint),'decisionNote',(SELECT x.decision_note FROM app_private.v39_overdue_reports x WHERE x.order_id=o.id AND x.complaint_id=p_complaint),
 'reported',EXISTS(SELECT 1 FROM app_private.v39_overdue_reports x WHERE x.order_id=o.id AND x.complaint_id=p_complaint),
 'canReport',o.status IN ('assigned','in_progress','returned') AND now()>=coalesce(o.effective_deadline_at,o.due_at)+interval '48 hours'
 AND NOT EXISTS(SELECT 1 FROM app_private.v39_overdue_reports x WHERE x.order_id=o.id AND x.complaint_id=p_complaint)) ORDER BY o.assigned_at),'[]'::jsonb) INTO result
 FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=p_complaint;
 RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.v42_owner_complaint_progress(p_complaint uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF NOT public.v56_session_active() OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=p_complaint AND citizen_id=auth.uid() AND NOT is_demonstration) THEN RETURN jsonb_build_object('found',false); END IF;
 RETURN app_private.v42_citizen_progress(p_complaint);
END $function$;

CREATE OR REPLACE FUNCTION public.v14_my_work_proofs(p_complaint uuid)
 RETURNS TABLE(order_id uuid, department_id text, storage_path text, before_storage_path text, submitted_at timestamp with time zone, distance_m numeric, location_result text, feedback text, order_status text, response_expires_at timestamp with time zone, can_respond boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.v56_session_active() OR NOT EXISTS(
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

CREATE OR REPLACE FUNCTION public.v1318_my_work_proofs(p_complaint uuid)
 RETURNS TABLE(order_id uuid, department_id text, storage_path text, submitted_at timestamp with time zone, distance_m numeric, location_result text, feedback text, order_status text, response_expires_at timestamp with time zone, can_respond boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.v56_session_active() OR NOT EXISTS(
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

CREATE OR REPLACE FUNCTION public.v1318_citizen_feedback(p_order uuid, p_complaint uuid, p_verdict text, p_note text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_order public.department_work_orders%ROWTYPE; v_evidence uuid;
BEGIN
  IF NOT public.v56_session_active() THEN RAISE EXCEPTION 'Active citizen session required' USING ERRCODE='42501'; END IF;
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

CREATE OR REPLACE FUNCTION public.v39_report_overdue_officer(p_complaint uuid, p_order uuid, p_rating integer, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); o public.department_work_orders%ROWTYPE; report_id uuid;
BEGIN
 IF NOT public.v56_session_active() OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=p_complaint AND citizen_id=actor AND NOT is_demonstration)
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
END $function$;

CREATE OR REPLACE FUNCTION public.v50_citizen_review_status(p_complaints uuid[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT coalesce(jsonb_agg(c.id),'[]'::jsonb) FROM public.complaints c
 WHERE public.v56_session_active() AND c.citizen_id=auth.uid() AND NOT c.is_demonstration
 AND cardinality(p_complaints)<=100 AND c.id=ANY(p_complaints)
 AND c.status IN ('assigned','accepted','in_progress')
 AND EXISTS(SELECT 1 FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=c.id AND o.status='pending_review')
 AND NOT EXISTS(SELECT 1 FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=c.id AND o.status<>'pending_review');
$function$;

CREATE OR REPLACE FUNCTION public.v1318_can_download_proof(p_path text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT public.v56_session_active() AND EXISTS (
    SELECT 1 FROM public.department_work_evidence e
    JOIN public.department_work_orders o ON o.id = e.order_id
    WHERE (e.storage_path = p_path OR e.before_storage_path = p_path) AND (
      public.v1318_can_view_order(o.id) OR
      (e.decision = 'approved' AND EXISTS (
        SELECT 1 FROM public.department_work_order_reports r
        JOIN public.complaints c ON c.id = r.complaint_id
        WHERE r.order_id = o.id AND c.citizen_id = auth.uid()
      ))
    )
  );
$function$;

CREATE OR REPLACE FUNCTION public.get_active_staff_department(p_user_id uuid)
 RETURNS TABLE(membership_id uuid, department_id text, department_name text, department_code text, membership_status text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT m.id, d.id, d.name, d.code, m.status
  FROM public.department_memberships AS m
  JOIN public.departments AS d ON d.id = m.department_id
  WHERE p_user_id IS NOT NULL
    AND p_user_id = (SELECT auth.uid())
    AND public.v56_session_active()
    AND m.user_id = p_user_id
    AND m.status = 'active'
    AND d.is_active = true
  LIMIT 1;
$function$;

