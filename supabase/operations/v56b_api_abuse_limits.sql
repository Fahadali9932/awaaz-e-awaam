-- V56B: bound unauthenticated guest access and staff credential-exchange abuse.
-- Limits are defense-in-depth; forwarded IP values are untrusted hints, not identities.
CREATE TABLE IF NOT EXISTS app_private.v56_request_limits(
 bucket text PRIMARY KEY, window_slot bigint NOT NULL, hits integer NOT NULL CHECK(hits>=0), updated_at timestamptz NOT NULL
);
ALTER TABLE app_private.v56_request_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.v56_request_limits FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION app_private.v56_take_bucket(p_bucket text,p_limit integer,p_seconds integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t timestamptz:=clock_timestamp(); slot bigint; allowed boolean;
BEGIN
 IF p_bucket IS NULL OR length(p_bucket)>180 OR p_limit NOT BETWEEN 1 AND 10000 OR p_seconds NOT BETWEEN 1 AND 3600 THEN RETURN false; END IF;
 slot:=floor(extract(epoch FROM t)/p_seconds)::bigint;
 INSERT INTO app_private.v56_request_limits AS x(bucket,window_slot,hits,updated_at)
 VALUES(p_bucket,slot,1,t)
 ON CONFLICT(bucket) DO UPDATE SET window_slot=EXCLUDED.window_slot,hits=CASE WHEN x.window_slot=EXCLUDED.window_slot THEN x.hits+1 ELSE 1 END,updated_at=EXCLUDED.updated_at
 WHERE x.window_slot<>EXCLUDED.window_slot OR x.hits<p_limit;
 allowed:=FOUND;
 RETURN allowed;
END $$;
REVOKE ALL ON FUNCTION app_private.v56_take_bucket(text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION app_private.v56_guest_quota()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE h jsonb; hint text; actor text;
BEGIN
 -- Reserve global capacity first; reject spoofed-header floods before creating new rows.
 IF NOT app_private.v56_take_bucket('guest:global:minute',600,60) THEN RETURN false; END IF;
 BEGIN h:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}'::jsonb); EXCEPTION WHEN OTHERS THEN h:='{}'::jsonb; END;
 hint:=left(trim(coalesce(nullif(h->>'cf-connecting-ip',''),nullif(h->>'x-real-ip',''),nullif(split_part(h->>'x-forwarded-for',',',1),''),'unknown')),128);
 actor:=CASE WHEN auth.uid() IS NOT NULL THEN 'user:'||auth.uid()::text ELSE 'network-hint:'||hint END;
 IF NOT app_private.v56_take_bucket('guest:actor:'||encode(extensions.digest(actor,'sha256'),'hex'),CASE WHEN hint='unknown' AND auth.uid() IS NULL THEN 600 ELSE 60 END,60) THEN RETURN false; END IF;
 IF random()<0.05 THEN
 DELETE FROM app_private.v56_request_limits q WHERE q.bucket IN (SELECT z.bucket FROM app_private.v56_request_limits z WHERE z.updated_at<now()-interval '2 days' ORDER BY z.updated_at LIMIT 200 FOR UPDATE SKIP LOCKED);
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION app_private.v56_guest_quota() FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.get_guest_complaint_status(p_tracking_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE cid uuid;
BEGIN
 IF NOT app_private.v56_guest_quota() THEN RETURN jsonb_build_object('found',false,'rate_limited',true); END IF;
 IF p_tracking_hash IS NULL OR trim(p_tracking_hash)!~*'^[0-9a-f]{64}$' THEN RETURN jsonb_build_object('found',false); END IF;
 SELECT id INTO cid FROM public.complaints WHERE guest_tracking_hash=lower(trim(p_tracking_hash)) AND NOT is_demonstration LIMIT 1;
 IF cid IS NULL THEN RETURN jsonb_build_object('found',false); END IF;
 RETURN app_private.v42_citizen_progress(cid);
END $function$;

CREATE OR REPLACE FUNCTION public.get_guest_complaint_narrative(p_tracking_number text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE narrative text;
BEGIN
  IF NOT app_private.v56_guest_quota() THEN RETURN jsonb_build_object('found',false,'rate_limited',true); END IF;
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
END $function$;

CREATE OR REPLACE FUNCTION public.v24_staff_login_prepare(p_identifier text, p_department text, p_key_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE t timestamptz:=clock_timestamp(); n integer; u record; matches integer; account_key text;
BEGIN
 IF NOT app_private.v56_take_bucket('staff:global:minute',120,60) THEN RETURN jsonb_build_object('allowed',false); END IF;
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
END $function$;

