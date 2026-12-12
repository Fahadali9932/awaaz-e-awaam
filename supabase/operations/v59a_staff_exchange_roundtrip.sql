-- Additive service-only wrapper: both original quota functions stay authoritative.
CREATE OR REPLACE FUNCTION public.v59_staff_exchange_prepare(
 p_client_hash text,p_identifier text,p_department text,p_key_hash text
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN
  RAISE EXCEPTION 'Service authorization required' USING ERRCODE='42501';
 END IF;
 IF NOT public.v56_edge_request_quota('staff-exchange',p_client_hash) THEN
  RETURN jsonb_build_object('allowed',false);
 END IF;
 -- Preserve the edge quota reservation even if credential preparation errors.
 BEGIN
  RETURN public.v24_staff_login_prepare(p_identifier,p_department,p_key_hash);
 EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('allowed',false,'unavailable',true);
 END;
END $$;
REVOKE ALL ON FUNCTION public.v59_staff_exchange_prepare(text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v59_staff_exchange_prepare(text,text,text,text) TO service_role;
