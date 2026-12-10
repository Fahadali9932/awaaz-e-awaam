ALTER TABLE public.v23_work_location_verifications ADD COLUMN IF NOT EXISTS provisional_match boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS consistent_sample_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.department_work_evidence ADD COLUMN IF NOT EXISTS provisional_location_match boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION public.v49_verify_work_location(p_order_id uuid,p_lat numeric,p_lng numeric,p_accuracy numeric,p_device_timestamp timestamptz,p_samples jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE r jsonb; g public.complaint_geo_points%ROWTYPE; a jsonb; lat numeric; lng numeric; acc numeric; stamp numeric; stamps numeric[]:=ARRAY[]::numeric[]; t_ms numeric:=extract(epoch from clock_timestamp())*1000; d double precision; delta double precision; n integer:=0; includes_selected boolean:=false; eligible boolean:=true; matched boolean:=false;
BEGIN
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
REVOKE ALL ON FUNCTION public.v49_verify_work_location(uuid,numeric,numeric,numeric,timestamptz,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.v49_verify_work_location(uuid,numeric,numeric,numeric,timestamptz,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.v23_record_verified_proof(p_order uuid, p_officer uuid, p_verification uuid, p_path text, p_mime text, p_bytes integer, p_sha256 text, p_before_path text DEFAULT NULL::text, p_before_mime text DEFAULT NULL::text, p_before_bytes integer DEFAULT NULL::integer, p_before_sha256 text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE o public.department_work_orders%ROWTYPE; v public.v23_work_location_verifications%ROWTYPE; proof uuid; loc text; prefix text;
BEGIN
 SELECT * INTO o FROM public.department_work_orders WHERE id=p_order FOR UPDATE;
 IF NOT FOUND OR o.officer_id IS DISTINCT FROM p_officer OR o.status<>'in_progress' OR NOT EXISTS(SELECT 1 FROM public.department_memberships m JOIN public.departments d ON d.id=m.department_id WHERE m.user_id=p_officer AND m.department_id=o.department_id AND m.staff_role='officer' AND m.status='active' AND NOT m.must_change_password AND d.is_active) THEN RAISE EXCEPTION 'Assigned active officer required' USING ERRCODE='42501'; END IF;
 SELECT * INTO v FROM public.v23_work_location_verifications WHERE id=p_verification AND order_id=p_order AND officer_id=p_officer FOR UPDATE;
 IF NOT FOUND OR v.consumed_at IS NOT NULL OR v.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'Fresh unused location verification required' USING ERRCODE='22023'; END IF;
 prefix:='work/'||o.department_id||'/'||p_order::text||'/';
 IF p_path IS NULL OR left(p_path,length(prefix))<>prefix OR (p_before_path IS NOT NULL AND left(p_before_path,length(prefix))<>prefix) THEN RAISE EXCEPTION 'Invalid work evidence path' USING ERRCODE='22023'; END IF;
 proof:=public.v1318_record_proof(p_order,p_officer,p_path,p_mime,p_bytes,p_sha256,v.latitude,v.longitude,v.accuracy,p_before_path,p_before_mime,p_before_bytes,p_before_sha256);
 loc:=CASE WHEN v.verified THEN 'near' WHEN v.result='no_baseline' THEN 'no_original_pin' ELSE 'needs_review' END;
 UPDATE public.department_work_evidence SET location_result=loc,original_distance_m=v.distance_m,provisional_location_match=v.provisional_match WHERE id=proof;
 UPDATE public.department_work_orders SET submitted_at=clock_timestamp(),gps_latitude=v.latitude,gps_longitude=v.longitude,gps_accuracy_m=v.accuracy,gps_distance_m=v.distance_m,gps_verified=v.verified,gps_exception_review=NOT v.verified,location_verification_id=v.id,evidence_hash=p_sha256,evidence_integrity_status='manual_review_required' WHERE id=o.id;
 UPDATE public.v23_work_location_verifications SET consumed_at=clock_timestamp() WHERE id=v.id;
 INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type)
 SELECT user_id,o.department_id,'Resolution ready for review','An officer submitted private work evidence.','verification' FROM public.department_memberships WHERE department_id=o.department_id AND staff_role='head' AND status='active';
 RETURN jsonb_build_object('success',true,'submitted',true,'proofId',proof,'gpsVerified',v.verified,'provisionalMatch',v.provisional_match,'gpsExceptionReview',NOT v.verified,'locationResult',loc,'distanceMeters',v.distance_m,'storagePath',p_path,'beforeStoragePath',p_before_path);
END; $function$

