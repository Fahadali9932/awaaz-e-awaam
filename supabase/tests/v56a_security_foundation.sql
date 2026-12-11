-- Disposable fixture only, after V55. Never run this against production.
-- Existing fixture has no compatibility description columns.
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS sanitized_description text;
UPDATE public.complaints SET description=coalesce(sanitized_description,'Synthetic complaint'),sanitized_description=coalesce(sanitized_description,'Synthetic complaint');
-- MIGRATION_INSERT
DO $$
DECLARE h uuid:='00000000-0000-4000-8000-000000000001'; o uuid:='00000000-0000-4000-8000-000000000002'; other uuid:='00000000-0000-4000-8000-000000000004'; claims jsonb; result jsonb; sid uuid;
BEGIN
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(h,true),true);
 IF NOT public.v1318_is_department_head('kmc') THEN RAISE EXCEPTION 'Valid head denied'; END IF;
 claims:=auth.jwt();
 PERFORM set_config('request.jwt.claims',jsonb_set(claims,'{session_id}',to_jsonb('00000000-0000-4000-8000-000000000000'::text))::text,true);
 IF public.v1318_is_department_head('kmc') OR public.v16_staff_operational_access(h,'kmc','head') THEN RAISE EXCEPTION 'Nonexistent head session accepted'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(h,true),true);
 result:=public.v36_show_staff_credentials('kmc',o);
 IF result->>'available'<>'false' OR result ? 'accessKey' THEN RAISE EXCEPTION 'Recoverable credential returned'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(other,true),true);
 BEGIN PERFORM public.v36_show_staff_credentials('kmc',o); RAISE EXCEPTION 'Cross-department account lookup accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
 IF public.v36_store_issued_officer_key('kmc',o,'SyntheticKeyNeverUsed') THEN RAISE EXCEPTION 'Credential escrow remains enabled'; END IF;
 IF EXISTS(SELECT 1 FROM app_private.v31_officer_key_escrow) THEN RAISE EXCEPTION 'Old escrow copy retained'; END IF;
 IF has_function_privilege('authenticated','app_private.v56_live_session(uuid,text)','execute') OR has_function_privilege('anon','public.v36_show_staff_credentials(text,uuid)','execute') THEN RAISE EXCEPTION 'Unsafe privilege'; END IF;
 BEGIN
 UPDATE public.complaints SET description='Different original text' WHERE id='55000000-0000-4000-8000-000000000001';
 RAISE EXCEPTION 'Unredacted alias accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
