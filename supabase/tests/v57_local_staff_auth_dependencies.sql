-- DISPOSABLE LOCAL SUPABASE TEST FIXTURE ONLY. Never apply to a hosted database.
-- Minimal equivalents of the V24/V32/V56 private quota dependencies required by V57.
ALTER TABLE public.department_memberships ADD COLUMN IF NOT EXISTS employee_id text;

CREATE TABLE IF NOT EXISTS app_private.v56_request_limits(
 bucket text PRIMARY KEY,
 window_slot bigint NOT NULL,
 hits integer NOT NULL CHECK(hits>=0),
 updated_at timestamptz NOT NULL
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
 ON CONFLICT(bucket) DO UPDATE SET window_slot=EXCLUDED.window_slot,
  hits=CASE WHEN x.window_slot=EXCLUDED.window_slot THEN x.hits+1 ELSE 1 END,
  updated_at=EXCLUDED.updated_at
 WHERE x.window_slot<>EXCLUDED.window_slot OR x.hits<p_limit;
 allowed:=FOUND;
 RETURN allowed;
END $$;
REVOKE ALL ON FUNCTION app_private.v56_take_bucket(text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE IF NOT EXISTS app_private.v24_staff_login_quota(
 key_hash text PRIMARY KEY CHECK(key_hash ~ '^[0-9a-f]{64}$'),
 window_started timestamptz NOT NULL,
 attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 11)
);
ALTER TABLE app_private.v24_staff_login_quota ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.v24_staff_login_quota FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE IF NOT EXISTS app_private.v32_staff_login_aliases(
 department_id text NOT NULL,
 alias text NOT NULL,
 membership_id uuid NOT NULL REFERENCES public.department_memberships(id) ON DELETE CASCADE,
 PRIMARY KEY(department_id,alias)
);
ALTER TABLE app_private.v32_staff_login_aliases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.v32_staff_login_aliases FROM PUBLIC,anon,authenticated,service_role;
