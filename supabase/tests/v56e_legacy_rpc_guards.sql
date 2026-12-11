-- Minimal synthetic dependency needed to compile the real location RPC.
CREATE TABLE IF NOT EXISTS public.complaint_geo_points(complaint_id uuid PRIMARY KEY,latitude numeric,longitude numeric);
-- MIGRATION_INSERT
-- Isolated V56E negative authorization tests. Never target the production database.
DO $$
DECLARE actor uuid:='00000000-0000-4000-8000-000000000005'; c uuid:='55000000-0000-4000-8000-000000000001'; o uuid:='55000000-0000-4000-8000-000000000011'; claims jsonb;
BEGIN
 claims:=public.v31_test_claims(actor,true)::jsonb;
 PERFORM set_config('request.jwt.claims',jsonb_set(claims,'{session_id}',to_jsonb('00000000-0000-4000-8000-000000000000'::text))::text,true);
 BEGIN PERFORM public.staff_update_complaint_status(c,'in_progress','','','',''); RAISE EXCEPTION 'Revoked status update accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.v1318_review_proof(o,true,''); RAISE EXCEPTION 'Revoked review accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.v1318_start_work(o); RAISE EXCEPTION 'Revoked start accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.v19_approve_resolution(o); RAISE EXCEPTION 'Revoked evidence approval accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.v23_submit_officer_profile_photo('not-an-object'); RAISE EXCEPTION 'Revoked profile submission accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.v40_flag_false_complaint(o,'other','test'); RAISE EXCEPTION 'Revoked flag accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.v49_verify_work_location(o,24,67,20,now(),'[]'); RAISE EXCEPTION 'Revoked location verification accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.v38_hod_route_complaint(c,ARRAY['kmc']); RAISE EXCEPTION 'Revoked legacy routing accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims',claims::text,true);
 BEGIN PERFORM public.staff_update_complaint_status(c,'in_progress','','','',''); RAISE EXCEPTION 'Citizen status update accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.v40_flag_false_complaint(o,'other','test'); RAISE EXCEPTION 'Citizen flag accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
