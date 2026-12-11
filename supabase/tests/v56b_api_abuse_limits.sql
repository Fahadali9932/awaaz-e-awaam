-- V56B isolated regression: helper is tested without sending production requests.
DO $$
BEGIN
 IF has_function_privilege('anon','app_private.v56_take_bucket(text,integer,integer)','execute') OR has_function_privilege('authenticated','app_private.v56_guest_quota()','execute') THEN RAISE EXCEPTION 'Rate limit helper exposed'; END IF;
 IF NOT app_private.v56_take_bucket('fixture:minute',2,3600) OR NOT app_private.v56_take_bucket('fixture:minute',2,3600) OR app_private.v56_take_bucket('fixture:minute',2,3600) THEN RAISE EXCEPTION 'Rate limiter exceeded capacity'; END IF;
 UPDATE app_private.v56_request_limits SET window_slot=window_slot-1 WHERE bucket='fixture:minute';
 IF NOT app_private.v56_take_bucket('fixture:minute',2,3600) THEN RAISE EXCEPTION 'Rate limiter did not reset'; END IF;
 IF app_private.v56_take_bucket('fixture:invalid',0,60) THEN RAISE EXCEPTION 'Invalid limit accepted'; END IF;
END $$;
