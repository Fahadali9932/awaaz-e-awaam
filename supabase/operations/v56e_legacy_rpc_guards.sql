-- V56E: explicitly reject revoked sessions before legacy wrapper side effects or lookups.
-- Existing authorization and business logic remain in the canonical target functions.
CREATE OR REPLACE FUNCTION public.staff_update_complaint_status(p_complaint_id uuid, p_new_status text, p_title_en text, p_title_ur text, p_note_en text, p_note_ur text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF NOT public.v56_session_active() THEN RAISE EXCEPTION 'Active session required' USING ERRCODE='42501'; END IF;
 IF NOT public.is_main_admin(auth.uid()) AND NOT EXISTS(SELECT 1 FROM public.complaints c WHERE c.id=p_complaint_id AND public.v16_staff_operational_access(auth.uid(),c.assigned_department_id,'head')) THEN RAISE EXCEPTION 'Complaint access denied' USING ERRCODE='42501'; END IF;
 IF p_new_status IS NULL OR p_new_status NOT IN ('accepted','in_progress') THEN
  RAISE EXCEPTION 'Use the authorized complaint lifecycle action' USING ERRCODE='42501';
 END IF;
 IF p_new_status='in_progress' AND NOT EXISTS(SELECT 1 FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=p_complaint_id AND o.status IN ('assigned','in_progress','pending_review','returned','verified')) THEN
  RAISE EXCEPTION 'Field assignment is required before marking work in progress' USING ERRCODE='23514';
 END IF;
 IF EXISTS(SELECT 1 FROM public.complaints c WHERE c.id=p_complaint_id AND c.status='partly_resolved') THEN RAISE EXCEPTION 'Use the authorized department lifecycle action for partially resolved complaints'; END IF;
 RETURN app_private.v26_update_complaint_status(p_complaint_id,p_new_status,p_title_en,p_title_ur,p_note_en,p_note_ur);
END;
$function$;

CREATE OR REPLACE FUNCTION public.v1318_review_proof(p_order uuid, p_approve boolean, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF NOT public.v56_session_active() THEN RAISE EXCEPTION 'Active session required' USING ERRCODE='42501'; END IF;
 IF p_approve IS NULL THEN RAISE EXCEPTION 'Review decision required' USING ERRCODE='22023'; END IF;
 IF p_approve THEN
  PERFORM public.v55_approve_resolution(p_order,coalesce(p_note,''));
 ELSE
  PERFORM public.v19_return_correction(p_order,p_note,24);
 END IF;
END; $function$;

CREATE OR REPLACE FUNCTION public.v1318_start_work(p_order uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF NOT public.v56_session_active() THEN RAISE EXCEPTION 'Active session required' USING ERRCODE='42501'; END IF;
 PERFORM public.v19_start_work_order(p_order);
END; $function$;

CREATE OR REPLACE FUNCTION public.v19_approve_resolution(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF NOT public.v56_session_active() THEN RAISE EXCEPTION 'Active session required' USING ERRCODE='42501'; END IF;
 RETURN public.v55_approve_resolution(p_order_id,'');
END; $function$;

CREATE OR REPLACE FUNCTION public.v23_submit_officer_profile_photo(p_path text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE p public.officer_profile_details%ROWTYPE;
BEGIN
 IF NOT public.v56_session_active() THEN RAISE EXCEPTION 'Active session required' USING ERRCODE='42501'; END IF;
 SELECT * INTO p FROM public.officer_profile_details WHERE user_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR NOT app_private.v56_live_session(auth.uid(),'aal2') OR NOT EXISTS(SELECT 1 FROM public.department_memberships m WHERE m.user_id=auth.uid() AND m.department_id=p.department_id AND m.status='active') THEN RAISE EXCEPTION 'Active staff identity required' USING ERRCODE='42501'; END IF;
 IF p_path IS NULL OR split_part(p_path,'/',1)<>auth.uid()::text OR p_path LIKE '%..%' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='staff-profile-photos-private' AND name=p_path) THEN RAISE EXCEPTION 'Private profile photograph required' USING ERRCODE='22023'; END IF;
 UPDATE public.officer_profile_details SET profile_photo_storage_path=p_path,approval_status='awaiting_approval',submitted_at=clock_timestamp(),rejection_reason=NULL,reviewed_by=NULL,reviewed_at=NULL,updated_at=clock_timestamp() WHERE user_id=auth.uid();
 RETURN jsonb_build_object('success',true,'status','awaiting_approval');
END; $function$;

CREATE OR REPLACE FUNCTION public.v40_flag_false_complaint(p_order uuid, p_reason text, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE anchor uuid;
BEGIN
 IF NOT public.v56_session_active() THEN RAISE EXCEPTION 'Active session required' USING ERRCODE='42501'; END IF;
 SELECT anchor_complaint_id INTO anchor FROM public.department_work_orders WHERE id=p_order AND officer_id=auth.uid() AND public.v16_staff_operational_access(auth.uid(),department_id,'officer');
 IF NOT FOUND THEN RAISE EXCEPTION 'Assigned officer required' USING ERRCODE='42501'; END IF;
 RETURN public.v42_flag_report(p_order,anchor,p_reason,p_note);
END $function$;

CREATE OR REPLACE FUNCTION public.v49_verify_work_location(p_order_id uuid, p_lat numeric, p_lng numeric, p_accuracy numeric, p_device_timestamp timestamp with time zone, p_samples jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE r jsonb; g public.complaint_geo_points%ROWTYPE; a jsonb; lat numeric; lng numeric; acc numeric; stamp numeric; stamps numeric[]:=ARRAY[]::numeric[]; t_ms numeric:=extract(epoch from clock_timestamp())*1000; d double precision; delta double precision; n integer:=0; includes_selected boolean:=false; eligible boolean:=true; matched boolean:=false;
BEGIN
 IF NOT public.v56_session_active() THEN RAISE EXCEPTION 'Active session required' USING ERRCODE='42501'; END IF;
 r:=public.v23_verify_work_location(p_order_id,p_lat,p_lng,p_accuracy,p_device_timestamp);
 IF r->>'status'='inconclusive_accuracy' AND (r->>'distanceMeters')::numeric<=50 AND p_accuracy<=150 AND jsonb_typeof(p_samples)='array' THEN
  IF jsonb_array_length(p_samples) BETWEEN 3 AND 12 THEN
   SELECT g0.* INTO g FROM public.complaint_geo_points g0 JOIN public.department_work_orders o ON o.anchor_complaint_id=g0.complaint_id WHERE o.id=p_order_id;
   IF FOUND THEN
    FOR a IN SELECT value FROM jsonb_array_elements(p_samples) LOOP
     IF jsonb_typeof(a->'latitude') IS DISTINCT FROM 'number' OR jsonb_typeof(a->'longitude') IS DISTINCT FROM 'number' OR jsonb_typeof(a->'accuracy') IS DISTINCT FROM 'number' OR jsonb_typeof(a->'timestamp') IS DISTINCT FROM 'number' THEN eligible:=false;EXIT;END IF;
     lat:=(a->>'latitude')::numeric;lng:=(a->>'longitude')::numeric;acc:=(a->>'accuracy')::numeric;stamp:=(a->>'timestamp')::numeric;
     IF NOT (lat BETWEEN 23.50 AND 28.60 AND lng BETWEEN 66.40 AND 71.20 AND acc>0 AND acc<=500 AND abs(stamp-t_ms)<=30000) THEN eligible:=false;EXIT;END IF;
     IF acc>150 THEN CONTINUE;END IF;
     d:=6371000*2*asin(least(1.0,sqrt(power(sin(radians((lat-g.latitude)::double precision)/2),2)+cos(radians(g.latitude::double precision))*cos(radians(lat::double precision))*power(sin(radians((lng-g.longitude)::double precision)/2),2))));
     delta:=6371000*2*asin(least(1.0,sqrt(power(sin(radians((lat-p_lat)::double precision)/2),2)+cos(radians(p_lat::double precision))*cos(radians(lat::double precision))*power(sin(radians((lng-p_lng)::double precision)/2),2))));
     IF d>50 OR delta>25 THEN eligible:=false;EXIT;END IF;
     IF lat=p_lat AND lng=p_lng AND acc=p_accuracy AND abs(stamp-extract(epoch from p_device_timestamp)*1000)<=1 THEN includes_selected:=true;END IF;
     IF NOT (stamp=ANY(stamps)) THEN stamps:=array_append(stamps,stamp);n:=n+1;END IF;
    END LOOP;
    matched:=eligible AND includes_selected AND n>=3 AND ((SELECT max(x)-min(x) FROM unnest(stamps) x)>=2000);
   END IF;
  END IF;
 END IF;
 IF matched THEN UPDATE public.v23_work_location_verifications SET provisional_match=true,consistent_sample_count=n WHERE id=(r->>'verificationId')::uuid;END IF;
 RETURN r||jsonb_build_object('provisionalMatch',matched);
END $function$;

-- Deprecated KMC routing entry points remain compatible without duplicating authorization logic.
CREATE OR REPLACE FUNCTION public.v38_hod_route_complaint(p_complaint uuid,p_departments text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 RETURN public.v43_hod_route_complaint('kmc',p_complaint,p_departments);
END $$;
CREATE OR REPLACE FUNCTION public.v38_hod_routing_queue(p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 RETURN public.v43_hod_routing_queue('kmc',p_offset);
END $$;
-- Preserve older transfer eligibility; use the canonical transaction if invoked.
CREATE OR REPLACE FUNCTION public.v38_hod_transfer_complaint(p_complaint uuid,p_source text,p_target text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM app_private.v38_require_head(p_source);
 IF NOT EXISTS(SELECT 1 FROM public.complaints c WHERE c.id=p_complaint AND c.status IN ('submitted','assigned','accepted')
 AND NOT EXISTS(SELECT 1 FROM public.department_work_order_reports r WHERE r.complaint_id=c.id)
 AND NOT EXISTS(SELECT 1 FROM public.department_work_orders o WHERE o.anchor_complaint_id=c.id)) THEN RAISE EXCEPTION 'Complaint not eligible for legacy transfer' USING ERRCODE='42501'; END IF;
 RETURN public.v42_hod_transfer_complaint(p_complaint,p_source,p_target,p_reason);
END $$;
