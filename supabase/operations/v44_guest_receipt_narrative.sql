-- Receipt capability authorizes only the citizen-submitted narrative, never other private fields.
-- The caller must supply the original high-entropy 24-digit receipt, not a case reference or hash.
CREATE OR REPLACE FUNCTION public.get_guest_complaint_narrative(p_tracking_number text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE narrative text;
BEGIN
  IF p_tracking_number IS NULL OR p_tracking_number !~ '^[0-9]{24}$' THEN
    RETURN jsonb_build_object('found', false);
  END IF;
  SELECT c.description INTO narrative
  FROM public.complaints c
  WHERE c.guest_tracking_hash = encode(extensions.digest(p_tracking_number, 'sha256'), 'hex')
    AND NOT c.is_demonstration
  LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('found', false); END IF;
  RETURN jsonb_build_object('found', true, 'narrative', narrative);
END $$;
REVOKE ALL ON FUNCTION public.get_guest_complaint_narrative(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_guest_complaint_narrative(text) TO anon, authenticated;
