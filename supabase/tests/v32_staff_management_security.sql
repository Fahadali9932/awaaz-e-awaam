-- Disposable V31 fixture only. Never run against production.
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='auth' AND table_name='users' AND column_name='email') THEN
  ALTER TABLE auth.users ADD COLUMN email text;
 END IF;
END $$;
UPDATE auth.users u SET email=p.email FROM public.profiles p WHERE p.id=u.id;
CREATE TABLE app_private.v24_staff_login_quota(key_hash text PRIMARY KEY,window_started timestamptz NOT NULL,attempts integer NOT NULL);
INSERT INTO app_private.v31_officer_attendance(membership_id,attendance_date,first_login_at,cutoff)
VALUES('10000000-0000-4000-8000-000000000002',current_date-1,now()-interval '1 day','10:00');
-- MIGRATION_INSERT
DO $$
DECLARE mid uuid:='10000000-0000-4000-8000-000000000002'; uid uuid:='00000000-0000-4000-8000-000000000002'; emp text; uname text;
BEGIN
 SELECT employee_id,staff_username INTO emp,uname FROM public.department_memberships WHERE id=mid;
 IF emp !~ '^off-[0-9a-f]{8}$' OR uname IS DISTINCT FROM 'kmc-'||emp THEN RAISE EXCEPTION 'Legacy ID not migrated'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.officer_profile_details WHERE user_id=uid AND employee_id=emp) THEN RAISE EXCEPTION 'Profile not synchronized'; END IF;
 IF (SELECT count(*) FROM app_private.v32_staff_login_aliases)<>4 THEN RAISE EXCEPTION 'Missing aliases'; END IF;
 IF (SELECT count(*) FROM app_private.v31_officer_attendance)<>1 THEN RAISE EXCEPTION 'Historical attendance lost'; END IF;
 IF has_table_privilege('authenticated','app_private.v32_staff_login_aliases','select') OR has_function_privilege('authenticated','public.v24_staff_login_prepare(text,text,text)','execute') OR has_function_privilege('authenticated','public.v31_record_officer_attendance(text)','execute') OR has_function_privilege('authenticated','public.v31_set_officer_attendance_time(text,uuid,time)','execute') OR has_function_privilege('authenticated','public.v31_officer_attendance_summary(text,uuid)','execute') OR has_function_privilege('authenticated','public.v31_shorten_officer_id(text,uuid,text)','execute') THEN RAISE EXCEPTION 'Unsafe RPC privilege'; END IF;
 IF public.v24_staff_login_prepare('kmc-off-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','kmc',repeat('1',64))->>'user_id' IS DISTINCT FROM uid::text THEN RAISE EXCEPTION 'Old username failed'; END IF;
 IF public.v24_staff_login_prepare('off-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','kmc',repeat('2',64))->>'user_id' IS DISTINCT FROM uid::text THEN RAISE EXCEPTION 'Old ID failed'; END IF;
 IF public.v24_staff_login_prepare(uname,'kmc',repeat('3',64))->>'user_id' IS DISTINCT FROM uid::text THEN RAISE EXCEPTION 'New username failed'; END IF;
 IF public.v24_staff_login_prepare(emp,'kmc',repeat('4',64))->>'user_id' IS DISTINCT FROM uid::text THEN RAISE EXCEPTION 'New ID failed'; END IF;
 IF public.v24_staff_login_prepare('kmc-off-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','kwsc',repeat('5',64)) ? 'user_id' THEN RAISE EXCEPTION 'Cross-department alias accepted'; END IF;
 UPDATE public.department_memberships SET status='revoked' WHERE id=mid;
 IF public.v24_staff_login_prepare(uname,'kmc',repeat('6',64)) ? 'user_id' THEN RAISE EXCEPTION 'Revoked officer login accepted'; END IF;
END $$;
