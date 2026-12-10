-- Receipt capability checked server-side. Only service_role may request private storage paths.
CREATE OR REPLACE FUNCTION public.v51_guest_approved_evidence(p_receipt text)
RETURNS TABLE(department_name text, reviewed_at timestamptz, storage_path text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT d.name,o.reviewed_at,e.storage_path
 FROM public.complaints c JOIN public.department_work_order_reports r ON r.complaint_id=c.id
 JOIN public.department_work_orders o ON o.id=r.order_id AND o.status='verified'
 JOIN public.departments d ON d.id=o.department_id
 JOIN LATERAL (SELECT x.storage_path FROM public.department_work_evidence x WHERE x.order_id=o.id AND x.decision='approved' ORDER BY x.submitted_at DESC LIMIT 1) e ON true
 WHERE p_receipt ~ '^[0-9]{24}$' AND c.guest_tracking_hash=encode(extensions.digest(p_receipt,'sha256'),'hex')
 AND NOT c.is_demonstration AND o.reviewed_at IS NOT NULL
 ORDER BY o.reviewed_at DESC LIMIT 20;
$$;
REVOKE ALL ON FUNCTION public.v51_guest_approved_evidence(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v51_guest_approved_evidence(text) TO service_role;
