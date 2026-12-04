-- V32: pause attendance and migrate generated legacy officer IDs; retain login aliases.
CREATE TABLE app_private.v32_staff_login_aliases (
 department_id text NOT NULL,
 alias text NOT NULL,
 membership_id uuid NOT NULL REFERENCES public.department_memberships(id) ON DELETE CASCADE,
 PRIMARY KEY(department_id,alias)
);
ALTER TABLE app_private.v32_staff_login_aliases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.v32_staff_login_aliases FROM PUBLIC, anon, authenticated, service_role;
LOCK TABLE public.department_memberships, public.officer_profile_details IN SHARE ROW EXCLUSIVE MODE;
DO $migration$
DECLARE m record; compact text; new_username text;
BEGIN
 FOR m IN SELECT id,user_id,department_id,employee_id,staff_username FROM public.department_memberships
 WHERE staff_role='officer' AND employee_id ~ '^off-[0-9a-f]{32}$' FOR UPDATE
 LOOP
   INSERT INTO app_private.v32_staff_login_aliases(department_id,alias,membership_id)
   SELECT DISTINCT m.department_id,lower(v),m.id
   FROM unnest(ARRAY[m.employee_id,m.staff_username]) AS v WHERE v IS NOT NULL;
   LOOP
     compact:='off-'||substr(replace(gen_random_uuid()::text,'-',''),1,8);
     new_username:=m.department_id||'-'||compact;
     EXIT WHEN NOT EXISTS(SELECT 1 FROM public.department_memberships d WHERE lower(d.staff_username) IN (compact,new_username)
       OR (d.department_id=m.department_id AND lower(d.employee_id) IN (compact,new_username)))
       AND NOT EXISTS(SELECT 1 FROM public.officer_profile_details d WHERE d.department_id=m.department_id AND lower(d.employee_id)=compact)
       AND NOT EXISTS(SELECT 1 FROM app_private.v32_staff_login_aliases x WHERE x.department_id=m.department_id AND x.alias IN (compact,new_username));
   END LOOP;
   UPDATE public.department_memberships SET employee_id=compact,staff_username=new_username,updated_at=now() WHERE id=m.id;
   UPDATE public.officer_profile_details SET employee_id=compact,updated_at=now() WHERE user_id=m.user_id AND department_id=m.department_id;
 END LOOP;
END $migration$;
CREATE OR REPLACE FUNCTION public.v24_staff_login_prepare(p_identifier text, p_department text, p_key_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE t timestamptz:=clock_timestamp(); n integer; u record; matches integer; account_key text;
BEGIN
 IF p_key_hash IS NULL OR p_key_hash !~ '^[0-9a-f]{64}$' OR p_identifier IS NULL OR length(p_identifier) NOT BETWEEN 1 AND 120 OR p_department IS NULL THEN
   RETURN jsonb_build_object('allowed',false);
 END IF;
 -- Bounded removal of old quota rows; avoids keeping login identifiers indefinitely.
 DELETE FROM app_private.v24_staff_login_quota q WHERE q.key_hash IN (
   SELECT stale.key_hash FROM app_private.v24_staff_login_quota stale
   WHERE stale.window_started<t-interval '24 hours' ORDER BY stale.window_started LIMIT 32 FOR UPDATE SKIP LOCKED
 );
 INSERT INTO app_private.v24_staff_login_quota(key_hash,window_started,attempts)
 VALUES(p_key_hash,t,1)
 ON CONFLICT(key_hash) DO UPDATE SET
  window_started=CASE WHEN app_private.v24_staff_login_quota.window_started<=t-interval '15 minutes' THEN t ELSE app_private.v24_staff_login_quota.window_started END,
  attempts=CASE WHEN app_private.v24_staff_login_quota.window_started<=t-interval '15 minutes' THEN 1 ELSE least(11,app_private.v24_staff_login_quota.attempts+1) END
 RETURNING attempts INTO n;
 IF n>10 THEN RETURN jsonb_build_object('allowed',false); END IF;
 SELECT count(DISTINCT m.user_id) INTO matches
 FROM public.department_memberships m JOIN public.departments d ON d.id=m.department_id
 JOIN auth.users a ON a.id=m.user_id JOIN public.profiles p ON p.id=m.user_id
 WHERE m.department_id=p_department AND d.is_active AND m.status='active' AND p.role='department_staff'
 AND (lower(m.staff_username)=p_identifier OR lower(m.employee_id)=p_identifier OR lower(a.email)=p_identifier OR EXISTS (SELECT 1 FROM app_private.v32_staff_login_aliases x WHERE x.membership_id=m.id AND x.department_id=m.department_id AND x.alias=p_identifier));
 IF matches<>1 THEN RETURN jsonb_build_object('allowed',true); END IF;
 SELECT a.id,a.email INTO u
 FROM public.department_memberships m JOIN public.departments d ON d.id=m.department_id
 JOIN auth.users a ON a.id=m.user_id JOIN public.profiles p ON p.id=m.user_id
 WHERE m.department_id=p_department AND d.is_active AND m.status='active' AND p.role='department_staff'
 AND (lower(m.staff_username)=p_identifier OR lower(m.employee_id)=p_identifier OR lower(a.email)=p_identifier OR EXISTS (SELECT 1 FROM app_private.v32_staff_login_aliases x WHERE x.membership_id=m.id AND x.department_id=m.department_id AND x.alias=p_identifier)) LIMIT 1;
 -- The same account shares one limit across email, employee ID and username.
 account_key:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to('v25-account:'||u.id::text,'UTF8')),'hex');
 INSERT INTO app_private.v24_staff_login_quota(key_hash,window_started,attempts)
 VALUES(account_key,t,1)
 ON CONFLICT(key_hash) DO UPDATE SET
  window_started=CASE WHEN app_private.v24_staff_login_quota.window_started<=t-interval '15 minutes' THEN t ELSE app_private.v24_staff_login_quota.window_started END,
  attempts=CASE WHEN app_private.v24_staff_login_quota.window_started<=t-interval '15 minutes' THEN 1 ELSE least(11,app_private.v24_staff_login_quota.attempts+1) END
 RETURNING attempts INTO n;
 IF n>10 THEN RETURN jsonb_build_object('allowed',false); END IF;
 RETURN jsonb_build_object('allowed',true,'user_id',u.id,'email',u.email);
END $function$
;
REVOKE ALL ON FUNCTION public.v24_staff_login_prepare(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v24_staff_login_prepare(text,text,text) TO service_role;
-- Preserve historical records. No attendance calls or new schedule rows while paused.
DROP TRIGGER IF EXISTS v31_init_officer_schedule ON public.department_memberships;
REVOKE ALL ON FUNCTION public.v31_record_officer_attendance(text),public.v31_set_officer_attendance_time(text,uuid,time),public.v31_officer_attendance_summary(text,uuid),public.v31_shorten_officer_id(text,uuid,text) FROM PUBLIC,anon,authenticated;
