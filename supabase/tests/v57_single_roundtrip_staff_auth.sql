-- Disposable V57 fixture compatibility only; never applied to hosted schema.
-- Avoid ALTER TABLE on Supabase-owned auth.users when the column already exists.
DO $fixture$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='auth' AND table_name='users' AND column_name='email') THEN
  ALTER TABLE auth.users ADD COLUMN email text;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='full_name') THEN
  ALTER TABLE public.profiles ADD COLUMN full_name text;
 END IF;
END
$fixture$;
UPDATE auth.users u SET email=p.email FROM public.profiles p WHERE p.id=u.id AND p.email IS NOT NULL;
UPDATE public.profiles SET full_name=coalesce(full_name,email,'Synthetic staff') WHERE full_name IS NULL;
INSERT INTO auth.users(id,email)
 VALUES('00000000-0000-4000-8000-000000000006','admin@example.invalid')
 ON CONFLICT(id) DO UPDATE SET email=EXCLUDED.email;
INSERT INTO public.profiles(id,role,email,full_name)
 VALUES('00000000-0000-4000-8000-000000000006','main_admin','admin@example.invalid','Synthetic admin')
 ON CONFLICT(id) DO UPDATE SET role=EXCLUDED.role,email=EXCLUDED.email,full_name=EXCLUDED.full_name;
-- MIGRATION_INSERT
-- V57 transactional regression. Test quota/session/membership mutations are rolled back; preamble rows exist only in the disposable DB.
BEGIN;
DO $test$
DECLARE v_result jsonb;v_head record;v_admin uuid;v_session uuid;v_claims jsonb;v_identity jsonb;i integer;
BEGIN
 IF has_function_privilege('anon','public.v57_staff_login_prepare(text,text,text,text,boolean)','EXECUTE')
  OR has_function_privilege('authenticated','public.v57_staff_login_prepare(text,text,text,text,boolean)','EXECUTE')
  OR NOT has_function_privilege('service_role','public.v57_staff_login_prepare(text,text,text,text,boolean)','EXECUTE') THEN RAISE EXCEPTION 'V57 login RPC grants are incorrect'; END IF;
 IF has_function_privilege('anon','public.v57_staff_session_identity(text,text)','EXECUTE')
  OR has_function_privilege('service_role','public.v57_staff_session_identity(text,text)','EXECUTE')
  OR NOT has_function_privilege('authenticated','public.v57_staff_session_identity(text,text)','EXECUTE')
  OR has_function_privilege('anon','app_auth_private.v57_staff_session_identity(text,text)','EXECUTE')
  OR has_function_privilege('service_role','app_auth_private.v57_staff_session_identity(text,text)','EXECUTE')
  OR NOT has_function_privilege('authenticated','app_auth_private.v57_staff_session_identity(text,text)','EXECUTE')
  OR NOT has_schema_privilege('authenticated','app_auth_private','USAGE')
  OR has_schema_privilege('authenticated','app_private','USAGE')
  OR to_regprocedure('app_private.v57_staff_session_identity(text,text)') IS NOT NULL
  OR (SELECT prosecdef FROM pg_proc WHERE oid='public.v57_staff_session_identity(text,text)'::regprocedure)
  OR NOT (SELECT prosecdef FROM pg_proc WHERE oid='app_auth_private.v57_staff_session_identity(text,text)'::regprocedure)
 THEN RAISE EXCEPTION 'V57 identity RPC grants or invoker boundary are incorrect'; END IF;
 PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
 v_result:=public.v57_staff_login_prepare('fixture','kmc',repeat('a',64),'invalid',true);
 IF v_result->>'allowed'<>'false' OR v_result->>'reason'<>'invalid' THEN RAISE EXCEPTION 'Invalid network hash accepted'; END IF;
 v_result:=public.v57_staff_login_prepare('v57-fixture-unknown','kmc',repeat('b',64),repeat('f',64),true);
 IF v_result->>'allowed'<>'true' OR v_result ? 'user_id' OR v_result ? 'email' THEN RAISE EXCEPTION 'Unknown identity response is not generic'; END IF;
 v_result:=public.v57_staff_login_prepare('','',repeat('c',64),repeat('e',64),false);
 IF v_result->>'allowed'<>'false' OR v_result->>'reason'<>'invalid' THEN RAISE EXCEPTION 'Invalid payload was not rejected'; END IF;
 FOR i IN 1..11 LOOP
  v_result:=public.v57_staff_login_prepare('v57-fixture-unknown-2','kmc',repeat('d',64),repeat('f',64),true);
  IF i<=10 AND v_result->>'allowed'<>'true' THEN RAISE EXCEPTION 'Identifier quota rejected early at %',i; END IF;
  IF i=11 AND v_result->>'reason'<>'rate_limited' THEN RAISE EXCEPTION 'Identifier quota did not reject attempt 11'; END IF;
 END LOOP;
 SELECT m.id AS membership_id,m.user_id,m.department_id,coalesce(nullif(lower(m.staff_username),''),lower(a.email)) AS identifier
 INTO v_head FROM public.department_memberships m JOIN auth.users a ON a.id=m.user_id
 WHERE m.staff_role='head' AND m.status='active' ORDER BY m.department_id LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'No active HOD fixture available'; END IF;
 -- Isolate the synthetic account quota from any real sign-in attempts; rollback restores it.
 DELETE FROM app_private.v24_staff_login_quota WHERE key_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to('v25-account:'||v_head.user_id::text,'UTF8')),'hex');
 FOR i IN 1..11 LOOP
  v_result:=public.v57_staff_login_prepare(v_head.identifier,v_head.department_id,lpad(to_hex(i),64,'0'),repeat('a',64),true);
  IF i<=10 AND (v_result->>'allowed'<>'true' OR v_result->>'user_id'<>v_head.user_id::text) THEN RAISE EXCEPTION 'Account quota rejected valid fixture early at %',i; END IF;
  IF i=11 AND v_result->>'reason'<>'rate_limited' THEN RAISE EXCEPTION 'Shared account quota did not reject attempt 11'; END IF;
 END LOOP;
 -- Synthetic Auth sessions and membership role fixture are transaction-local.
 v_session:=md5(random()::text||clock_timestamp()::text)::uuid;
 INSERT INTO auth.sessions(id,user_id,created_at,aal,not_after) VALUES(v_session,v_head.user_id,now(),'aal1',now()+interval '5 minutes');
 v_claims:=jsonb_build_object('sub',v_head.user_id::text,'role','authenticated','aal','aal1','session_id',v_session::text);
 PERFORM set_config('request.jwt.claims',v_claims::text,true);PERFORM set_config('request.jwt.claim',v_claims::text,true);PERFORM set_config('request.jwt.claim.sub',v_head.user_id::text,true);
 v_identity:=public.v57_staff_session_identity('head',v_head.department_id);
 IF v_identity->>'role'<>'head' OR v_identity->>'department'<>v_head.department_id THEN RAISE EXCEPTION 'HOD AAL1 pending identity failed'; END IF;
 IF public.v57_staff_session_identity('officer',v_head.department_id) IS NOT NULL THEN RAISE EXCEPTION 'HOD identity crossed into officer portal'; END IF;
 IF public.v57_staff_session_identity('head','not-a-department') IS NOT NULL THEN RAISE EXCEPTION 'Invalid department scope accepted'; END IF;
 v_session:=md5(random()::text||clock_timestamp()::text)::uuid;
 INSERT INTO auth.sessions(id,user_id,created_at,aal,not_after) VALUES(v_session,v_head.user_id,now(),'aal2',now()+interval '5 minutes');
 v_claims:=jsonb_build_object('sub',v_head.user_id::text,'role','authenticated','aal','aal2','session_id',v_session::text);
 PERFORM set_config('request.jwt.claims',v_claims::text,true);PERFORM set_config('request.jwt.claim',v_claims::text,true);PERFORM set_config('request.jwt.claim.sub',v_head.user_id::text,true);
 v_identity:=public.v57_staff_session_identity('head',v_head.department_id);
 IF v_identity->>'role'<>'head' OR v_identity->>'department'<>v_head.department_id THEN RAISE EXCEPTION 'HOD AAL2 identity failed'; END IF;
 UPDATE public.department_memberships SET staff_role='officer',must_change_password=false,credential_reset_at=NULL WHERE id=v_head.membership_id;
 v_session:=md5(random()::text||clock_timestamp()::text)::uuid;
 INSERT INTO auth.sessions(id,user_id,created_at,aal,not_after) VALUES(v_session,v_head.user_id,now(),'aal1',now()+interval '5 minutes');
 v_claims:=jsonb_build_object('sub',v_head.user_id::text,'role','authenticated','aal','aal1','session_id',v_session::text);
 PERFORM set_config('request.jwt.claims',v_claims::text,true);PERFORM set_config('request.jwt.claim',v_claims::text,true);PERFORM set_config('request.jwt.claim.sub',v_head.user_id::text,true);
 v_identity:=public.v57_staff_session_identity('officer',v_head.department_id);
 IF v_identity->>'role'<>'officer' OR v_identity->>'department'<>v_head.department_id THEN RAISE EXCEPTION 'Officer AAL1 identity failed'; END IF;
 SELECT id INTO v_admin FROM public.profiles WHERE role='main_admin' LIMIT 1;
 IF v_admin IS NULL THEN RAISE EXCEPTION 'Main admin fixture unavailable'; END IF;
 v_session:=md5(random()::text||clock_timestamp()::text)::uuid;
 INSERT INTO auth.sessions(id,user_id,created_at,aal,not_after) VALUES(v_session,v_admin,now(),'aal2',now()+interval '5 minutes');
 v_claims:=jsonb_build_object('sub',v_admin::text,'role','authenticated','aal','aal2','session_id',v_session::text);
 PERFORM set_config('request.jwt.claims',v_claims::text,true);PERFORM set_config('request.jwt.claim',v_claims::text,true);PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
 v_identity:=public.v57_staff_session_identity('admin',NULL);
 IF v_identity->>'role'<>'admin' OR v_identity->>'department' IS NOT NULL THEN RAISE EXCEPTION 'Main admin AAL2 identity failed'; END IF;
END
$test$;
ROLLBACK;
