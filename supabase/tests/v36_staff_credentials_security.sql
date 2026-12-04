-- Disposable fixture only, after V35.
-- Use generated-shaped synthetic key, never a real credential.
UPDATE public.department_memberships SET status='active',must_change_password=false WHERE staff_role='officer';
UPDATE auth.users SET encrypted_password=extensions.crypt('TestOnlyKey#1234567',extensions.gen_salt('bf',4)) WHERE id='00000000-0000-4000-8000-000000000002';
-- MIGRATION_INSERT
DO $$
DECLARE officer uuid:='00000000-0000-4000-8000-000000000002'; head uuid:='00000000-0000-4000-8000-000000000001'; other_head uuid:='00000000-0000-4000-8000-000000000004'; r jsonb; sid uuid;
BEGIN
 IF has_function_privilege('anon','public.v36_show_staff_credentials(text,uuid)','execute') OR has_function_privilege('authenticated','public.v36_store_issued_officer_key(text,uuid,text)','execute') THEN RAISE EXCEPTION 'Unsafe grant'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 r:=public.v36_show_staff_credentials('kmc',officer);
 IF r->>'available'<>'false' OR r ? 'accessKey' OR r->>'staffUsername' IS NULL THEN RAISE EXCEPTION 'Legacy recovery state invalid'; END IF;
 PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
 IF public.v36_store_issued_officer_key('kmc',officer,'WrongTestKey123456') THEN RAISE EXCEPTION 'Mismatched key accepted'; END IF;
 IF NOT public.v36_store_issued_officer_key('kmc',officer,'TestOnlyKey#1234567') THEN RAISE EXCEPTION 'Valid key rejected'; END IF;
 UPDATE auth.users SET last_sign_in_at=now() WHERE id=officer;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 r:=public.v36_show_staff_credentials('kmc',officer);
 IF r->>'accessKey' IS DISTINCT FROM 'TestOnlyKey#1234567' OR r->>'available'<>'true' OR r->>'officialEmail' IS NULL THEN RAISE EXCEPTION 'Credential reveal failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM app_private.v31_officer_audit WHERE actor_id=head AND action='staff_credentials_viewed') THEN RAISE EXCEPTION 'Missing reveal audit'; END IF;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,false),true);
 BEGIN PERFORM public.v36_show_staff_credentials('kmc',officer); RAISE EXCEPTION 'Stale MFA accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(other_head,true),true);
 BEGIN PERFORM public.v36_show_staff_credentials('kmc',officer); RAISE EXCEPTION 'Cross-department reveal'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(officer,true),true);
 BEGIN PERFORM public.v36_show_staff_credentials('kmc',officer); RAISE EXCEPTION 'Officer reveal'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true,'aal1'),true);
 BEGIN PERFORM public.v36_show_staff_credentials('kmc',officer); RAISE EXCEPTION 'AAL1 head reveal'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE auth.users SET encrypted_password=extensions.crypt('DifferentTestKey12',extensions.gen_salt('bf',4)) WHERE id=officer;
 PERFORM set_config('request.jwt.claims',public.v31_test_claims(head,true),true);
 r:=public.v36_show_staff_credentials('kmc',officer);
 IF r->>'available'<>'false' OR r ? 'accessKey' THEN RAISE EXCEPTION 'Stale key revealed'; END IF;
 PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
 IF NOT public.v36_store_issued_officer_key('kmc',officer,'DifferentTestKey12') THEN RAISE EXCEPTION 'Replacement key rejected'; END IF;
 SELECT secret_id INTO sid FROM app_private.v31_officer_key_escrow WHERE membership_id='10000000-0000-4000-8000-000000000002';
 UPDATE public.department_memberships SET status='revoked' WHERE user_id=officer;
 IF EXISTS(SELECT 1 FROM vault.secrets WHERE id=sid) THEN RAISE EXCEPTION 'Revoked secret retained'; END IF;
END $$;
