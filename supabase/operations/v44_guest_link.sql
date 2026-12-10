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
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required to claim complaints.'; END IF;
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
$function$
;
REVOKE ALL ON FUNCTION public.v44_link_tracking_receipt(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v44_link_tracking_receipt(text) TO authenticated;
