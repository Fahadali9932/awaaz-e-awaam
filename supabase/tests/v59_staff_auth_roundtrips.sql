-- Disposable fixtures only. Existing security functions are real repo SQL.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name text;
GRANT SELECT ON public.profiles,public.department_memberships TO authenticated;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department_memberships ENABLE ROW LEVEL SECURITY;
CREATE POLICY v59_fixture_profile_self ON public.profiles FOR SELECT TO authenticated USING (id=auth.uid());
CREATE POLICY v59_fixture_membership_self ON public.department_memberships FOR SELECT TO authenticated USING (user_id=auth.uid());
GRANT EXECUTE ON FUNCTION public.v16_staff_operational_access(uuid,text,text) TO authenticated;
TRUNCATE app_private.v56_request_limits,app_private.v24_staff_login_quota;
DO $$
BEGIN
 IF has_function_privilege('anon','public.v59_staff_exchange_prepare(text,text,text,text)','execute')
 OR has_function_privilege('authenticated','public.v59_staff_exchange_prepare(text,text,text,text)','execute')
 OR NOT has_function_privilege('service_role','public.v59_staff_exchange_prepare(text,text,text,text)','execute')
 OR has_function_privilege('anon','public.v59_head_session_projection(text)','execute')
 OR has_function_privilege('service_role','public.v59_head_session_projection(text)','execute')
 OR NOT has_function_privilege('authenticated','public.v59_head_session_projection(text)','execute')
 THEN RAISE EXCEPTION 'Unexpected V59 function privileges'; END IF;
END $$;
-- Reserve exactly the same network, global, identifier, and alias-shared account quotas.
SELECT set_config('request.jwt.claims','{"role":"service_role"}',false);
SET ROLE service_role;
DO $$
DECLARE r jsonb; i integer; identifier text;
BEGIN
 FOR i IN 1..10 LOOP
  identifier:=CASE WHEN i%2=0 THEN 'head@example.invalid' ELSE 'kmc-head-1' END;
  r:=public.v59_staff_exchange_prepare(repeat('a',64),identifier,'kmc',encode(sha256(convert_to(identifier,'UTF8')),'hex'));
  IF r->>'user_id' IS DISTINCT FROM '00000000-0000-4000-8000-000000000001' THEN RAISE EXCEPTION 'Valid alias denied: %',r; END IF;
 END LOOP;
 r:=public.v59_staff_exchange_prepare(repeat('a',64),'head-1','kmc',repeat('b',64));
 IF r->>'allowed' IS DISTINCT FROM 'false' OR r?'user_id' THEN RAISE EXCEPTION 'Shared account quota bypass'; END IF;
 FOR i IN 12..20 LOOP
  r:=public.v59_staff_exchange_prepare(repeat('a',64),'unknown-'||i,'kmc',encode(sha256(convert_to(i::text,'UTF8')),'hex'));
  IF r->>'allowed' IS DISTINCT FROM 'true' OR r?'user_id' THEN RAISE EXCEPTION 'Unknown identity exposed'; END IF;
 END LOOP;
 r:=public.v59_staff_exchange_prepare(repeat('a',64),'unknown-final','kmc',repeat('c',64));
 IF r->>'allowed' IS DISTINCT FROM 'false' OR r?'user_id' THEN RAISE EXCEPTION 'Network quota bypass'; END IF;
 r:=public.v59_staff_exchange_prepare(repeat('d',64),'kmc-head-1','kwsc',repeat('e',64));
 IF r?'user_id' THEN RAISE EXCEPTION 'Cross-department identity exposed'; END IF;
END $$;
RESET ROLE;
-- Verify quota reservations are real, not a newly reset counter.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM app_private.v56_request_limits WHERE bucket='edge:staff-exchange:'||repeat('a',64) AND hits=20)
 OR NOT EXISTS(SELECT 1 FROM app_private.v56_request_limits WHERE bucket='staff:global:minute' AND hits>=20)
 THEN RAISE EXCEPTION 'Existing quota counters not used'; END IF;
END $$;
-- HOD pending vs. operational sessions, role and department isolation, revocation.
SELECT set_config('request.jwt.claims',public.v31_test_claims('00000000-0000-4000-8000-000000000001',true,'aal1'),false);
SET ROLE authenticated;
DO $$ BEGIN
 IF public.v59_head_session_projection('kmc')->>'aal' IS DISTINCT FROM 'aal1' OR public.v59_head_session_projection('kwsc') IS NOT NULL THEN RAISE EXCEPTION 'Pending HOD scope failed'; END IF;
 IF public.v16_staff_operational_access(auth.uid(),'kmc','head') THEN RAISE EXCEPTION 'AAL1 operational access'; END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims',public.v31_test_claims('00000000-0000-4000-8000-000000000001',true),false);
SET ROLE authenticated;
DO $$ BEGIN
 IF public.v59_head_session_projection('kmc')->>'aal' IS DISTINCT FROM 'aal2' THEN RAISE EXCEPTION 'Verified head denied'; END IF;
END $$;
SELECT set_config('request.jwt.claims',jsonb_set(auth.jwt(),'{session_id}',to_jsonb('00000000-0000-4000-8000-000000000000'::text))::text,false);
DO $$ BEGIN IF public.v59_head_session_projection('kmc') IS NOT NULL THEN RAISE EXCEPTION 'Revoked head accepted'; END IF; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims',public.v31_test_claims('00000000-0000-4000-8000-000000000005',true),false);
SET ROLE authenticated;
DO $$ BEGIN IF public.v59_head_session_projection('kmc') IS NOT NULL THEN RAISE EXCEPTION 'Citizen accepted as HOD'; END IF; END $$;
RESET ROLE;
