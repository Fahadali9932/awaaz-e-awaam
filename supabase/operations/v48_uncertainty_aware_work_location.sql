CREATE OR REPLACE FUNCTION public.v23_verify_work_location(p_order_id uuid, p_lat numeric, p_lng numeric, p_accuracy numeric, p_device_timestamp timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE o public.department_work_orders%ROWTYPE; g public.complaint_geo_points%ROWTYPE; v public.v23_work_location_verifications%ROWTYPE; d numeric; state text; t timestamptz:=clock_timestamp();
BEGIN
 SELECT * INTO o FROM public.department_work_orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND OR o.officer_id IS DISTINCT FROM auth.uid() OR public.v16_staff_operational_access(auth.uid(),o.department_id,'officer') IS NOT TRUE THEN RAISE EXCEPTION 'Assigned active officer required' USING ERRCODE='42501'; END IF;
 IF o.status<>'in_progress' THEN RAISE EXCEPTION 'Start work before verifying location' USING ERRCODE='22023'; END IF;
 IF (p_lat BETWEEN 23.50 AND 28.60 AND p_lng BETWEEN 66.40 AND 71.20 AND p_accuracy>0 AND p_accuracy<=500) IS NOT TRUE OR p_device_timestamp IS NULL OR abs(extract(epoch FROM (t-p_device_timestamp)))>300 THEN RAISE EXCEPTION 'Invalid or stale device location' USING ERRCODE='22023'; END IF;
 IF EXISTS (SELECT 1 FROM public.v23_work_location_verifications WHERE order_id=o.id AND officer_id=auth.uid() AND created_at>t-interval '2 seconds') THEN RAISE EXCEPTION 'Wait before retrying location' USING ERRCODE='22023'; END IF;
 SELECT * INTO g FROM public.complaint_geo_points WHERE complaint_id=o.anchor_complaint_id;
 IF g.complaint_id IS NULL THEN state:='no_baseline';
 ELSE
 d:=(6371000*2*asin(least(1.0,sqrt(power(sin(radians((p_lat-g.latitude)::double precision)/2),2)+cos(radians(g.latitude::double precision))*cos(radians(p_lat::double precision))*power(sin(radians((p_lng-g.longitude)::double precision)/2),2)))))::numeric;
 state:=CASE WHEN d+p_accuracy<=50 THEN 'verified' WHEN d-p_accuracy>50 THEN 'outside_radius' ELSE 'inconclusive_accuracy' END;
 END IF;
 UPDATE public.v23_work_location_verifications SET expires_at=t WHERE order_id=o.id AND officer_id=auth.uid() AND consumed_at IS NULL AND expires_at>t;
 INSERT INTO public.v23_work_location_verifications(order_id,officer_id,latitude,longitude,accuracy,distance_m,verified,result,created_at,expires_at)
 VALUES(o.id,auth.uid(),p_lat,p_lng,p_accuracy,round(d,2),state='verified',state,t,t+interval '5 minutes') RETURNING * INTO v;
 RETURN jsonb_build_object('verificationId',v.id,'orderId',v.order_id,'officerId',v.officer_id,'verified',v.verified,'distanceMeters',v.distance_m,'accuracyMeters',v.accuracy,'status',v.result,'verifiedAt',v.created_at,'expiresAt',v.expires_at,'consumed',false,'message',CASE WHEN v.verified THEN 'Location estimate and reported uncertainty fit within 50m of the stored complaint pin.' ELSE 'Location requires supervisory exception review.' END);
END; $function$
;
