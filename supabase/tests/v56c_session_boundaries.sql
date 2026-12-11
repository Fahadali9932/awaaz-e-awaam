-- Additional fixture dependencies for the complete deployed RPC definitions.
ALTER TABLE public.departments ADD COLUMN IF NOT EXISTS name text;
ALTER TABLE public.departments ADD COLUMN IF NOT EXISTS code text;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS claim_code_hash text;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS claimed_at timestamptz;
CREATE TABLE IF NOT EXISTS public.auth_rate_limits(id uuid DEFAULT gen_random_uuid(),identifier text UNIQUE NOT NULL,failed_attempts integer NOT NULL DEFAULT 0,first_attempt_at timestamptz NOT NULL DEFAULT now(),last_attempt_at timestamptz NOT NULL DEFAULT now(),locked_until timestamptz);
CREATE OR REPLACE FUNCTION public.v1318_can_view_order(p_order uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT EXISTS (SELECT 1 FROM public.department_work_orders o WHERE o.id=p_order
  AND auth.uid() IS NOT NULL AND (
    public.v1318_is_department_head(o.department_id)
    OR (o.officer_id=auth.uid() AND public.v16_staff_operational_access(auth.uid(),o.department_id,'officer'))
  ));
$function$;
-- Match the production SELECT grants needed by existing cross-table policies in the isolated fixture.
GRANT SELECT ON public.department_work_orders,public.department_work_order_reports,public.department_memberships,public.departments TO authenticated;
-- MIGRATION_INSERT
-- Disposable V56C regression. No live users or complaint data.
-- Test real authenticated role with synthetic owner; its session is intentionally invalidated.
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
GRANT SELECT(id,citizen_id) ON public.complaints TO authenticated;
CREATE POLICY v56_test_owner ON public.complaints FOR SELECT TO authenticated USING (citizen_id=auth.uid());
DO $$
DECLARE citizen uuid:='00000000-0000-4000-8000-000000000005'; claims jsonb;
BEGIN
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(citizen,true),true);
 IF NOT public.v56_session_active() THEN RAISE EXCEPTION 'Live citizen session rejected'; END IF;
 claims:=auth.jwt();
 PERFORM set_config('request.jwt.claims',jsonb_set(claims,'{session_id}',to_jsonb('00000000-0000-4000-8000-000000000000'::text))::text,true);
 IF public.v56_session_active() THEN RAISE EXCEPTION 'Revoked citizen session accepted'; END IF;
 IF (public.v42_owner_complaint_progress('55000000-0000-4000-8000-000000000001')->>'found') IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Revoked owner RPC accepted'; END IF;
 BEGIN PERFORM public.v44_link_tracking_receipt(repeat('a',64)); RAISE EXCEPTION 'Revoked claim session accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.v1318_citizen_feedback('55000000-0000-4000-8000-000000000011','55000000-0000-4000-8000-000000000001','confirmed',''); RAISE EXCEPTION 'Revoked feedback session accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.v56_edge_request_quota('guest-proof',repeat('a',64)); RAISE EXCEPTION 'Nonservice quota access'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.v56_security_metrics(); RAISE EXCEPTION 'Non-admin security metrics access'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
 IF NOT public.v56_edge_request_quota('guest-proof',repeat('a',64)) OR public.v56_edge_request_quota('unknown',repeat('a',64)) THEN RAISE EXCEPTION 'Quota validation failed'; END IF;
 IF public.v56_security_metrics()->>'recoverableStaffKeys'<>'0' THEN RAISE EXCEPTION 'Escrow remains'; END IF;
END $$;
SELECT set_config('request.jwt.claims',public.v31_test_claims('00000000-0000-4000-8000-000000000005',true),false);
SET ROLE authenticated;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.complaints WHERE id='55000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Valid owner denied'; END IF; END $$;
SELECT set_config('request.jwt.claims',jsonb_set(auth.jwt(),'{session_id}',to_jsonb('00000000-0000-4000-8000-000000000000'::text))::text,false);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.complaints WHERE id='55000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Revoked session read allowed'; END IF; END $$;
RESET ROLE;
