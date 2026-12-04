-- Only run against v31_fixture.sql in a disposable database.
\set ON_ERROR_STOP on
begin;
do $$begin
 if has_function_privilege('anon','public.v31_reveal_officer_key(text,uuid)','execute') or
    has_function_privilege('anon','public.v31_officer_attendance_summary(text,uuid)','execute') or
    has_function_privilege('authenticated','public.v31_store_officer_key(text,uuid,text,timestamptz)','execute') or
    has_function_privilege('authenticated','public.v31_forget_officer_key(text,uuid)','execute') or
    has_table_privilege('authenticated','app_private.v31_officer_key_escrow','select') or
    has_table_privilege('authenticated','app_private.v31_officer_attendance','select')
 then raise exception 'Unsafe direct privileges'; end if;
 if (select count(*) from app_private.v31_officer_schedule)<>2 then raise exception 'Officer defaults not seeded';end if;
end$$;
-- Establish 8 days of simulated historical records; Friday must be off even if a login exists.
update app_private.v31_officer_schedule set effective_date=(now() at time zone 'Asia/Karachi')::date-8 where membership_id='10000000-0000-4000-8000-000000000002';
insert into app_private.v31_officer_attendance(membership_id,attendance_date,first_login_at,cutoff)
select '10000000-0000-4000-8000-000000000002',d::date,(d::date+time '09:50') at time zone 'Asia/Karachi',time '10:00'
from generate_series((now() at time zone 'Asia/Karachi')::date-7,(now() at time zone 'Asia/Karachi')::date-1,interval '1 day') d;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$begin
 if public.v31_store_officer_key('kmc','00000000-0000-4000-8000-000000000002','incorrect-fixture-key-123',now()) then raise exception 'Wrong Auth hash accepted';end if;
 if not public.v31_store_officer_key('kmc','00000000-0000-4000-8000-000000000002','test-only-unused-key-12345',now()) then raise exception 'Unused temporary key not stored';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims',public.v31_test_claims('00000000-0000-4000-8000-000000000001',false),true);
do $$begin
 begin perform public.v31_reveal_officer_key('kmc','00000000-0000-4000-8000-000000000002');raise exception 'Stale MFA revealed secret';exception when insufficient_privilege then null;end;
 begin perform public.v31_shorten_officer_id('kmc','00000000-0000-4000-8000-000000000002','off-abcdefghjk');raise exception 'Stale MFA renamed officer';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims',public.v31_test_claims('00000000-0000-4000-8000-000000000001',true),true);
do $$declare result jsonb;begin
 result:=public.v31_officer_attendance_summary('kmc','00000000-0000-4000-8000-000000000002');
 if result->>'cutoff'<>'10:00' or not exists(select 1 from jsonb_array_elements(result->'days') d where d->>'status'='off' and extract(isodow from (d->>'date')::date)=5)
 or not exists(select 1 from jsonb_array_elements(result->'days') d where d->>'status'='present') then raise exception 'Attendance history invalid';end if;
 if public.v31_set_officer_attendance_time('kmc','00000000-0000-4000-8000-000000000002',time '09:30')->>'effectiveDate'<>((now() at time zone 'Asia/Karachi')::date+1)::text then raise exception 'Schedule not effective tomorrow';end if;
 result:=public.v31_officer_attendance_summary('kmc','00000000-0000-4000-8000-000000000002');
 if result->>'cutoff'<>'10:00' or result->>'nextCutoff'<>'09:30' then raise exception 'Schedule changed historical cutoff';end if;
 result:=public.v31_reveal_officer_key('kmc','00000000-0000-4000-8000-000000000002');
 if result->>'temporaryAccessKey' is distinct from 'test-only-unused-key-12345' then raise exception 'Fresh MFA recovery failed';end if;
 if public.v31_reveal_officer_key('kmc','00000000-0000-4000-8000-000000000002')->>'temporaryAccessKey' is distinct from 'test-only-unused-key-12345' then raise exception 'Reveal rotated key';end if;
 begin perform public.v31_reveal_officer_key('kwsc','00000000-0000-4000-8000-000000000003');raise exception 'Cross-department secret access';exception when insufficient_privilege then null;end;
 begin perform public.v31_officer_attendance_summary('kwsc','00000000-0000-4000-8000-000000000003');raise exception 'Cross-department attendance access';exception when insufficient_privilege then null;end;
 begin perform public.v31_remove_officer('kmc','00000000-0000-4000-8000-000000000001','test head removal');raise exception 'Head removal allowed';exception when insufficient_privilege then null;end;
 result:=public.v31_shorten_officer_id('kmc','00000000-0000-4000-8000-000000000002','off-abcdefghjk');
 if result->>'staffUsername'<>'kmc-off-abcdefghjk' then raise exception 'Compact username mismatch';end if;
end$$;
reset role;
do $$begin if not exists(select 1 from public.officer_profile_details where user_id='00000000-0000-4000-8000-000000000002' and employee_id='off-abcdefghjk') then raise exception 'Profile identity not synchronized';end if;end$$;
update auth.users set last_sign_in_at=now() where id='00000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims',public.v31_test_claims('00000000-0000-4000-8000-000000000001',true),true);
do $$begin if public.v31_reveal_officer_key('kmc','00000000-0000-4000-8000-000000000002')->>'available'<>'false' then raise exception 'Used key revealed';end if;end$$;
reset role;
do $$begin if exists(select 1 from vault.secrets) then raise exception 'Used key not purged';end if;end$$;
-- Officer sign-in must only record own department; fresh TOTP timing is server-derived.
set local role authenticated;
select set_config('request.jwt.claims',public.v31_test_claims('00000000-0000-4000-8000-000000000002',true),true);
do $$declare a jsonb; b jsonb;begin
 a:=public.v31_record_officer_attendance('kmc');b:=public.v31_record_officer_attendance('kmc');
 if a->>'status' not in ('present','late','off') or a is distinct from b then raise exception 'Idempotent verified sign-in failed';end if;
 begin perform public.v31_record_officer_attendance('kwsc');raise exception 'Cross-department attendance mutation';exception when insufficient_privilege then null;end;
 begin perform public.v31_remove_officer('kmc','00000000-0000-4000-8000-000000000002','officer removes own account');raise exception 'Officer could remove account';exception when insufficient_privilege then null;end;
end$$;
reset role;
insert into public.department_work_orders(officer_id,department_id,status) values('00000000-0000-4000-8000-000000000002','kmc','assigned');
set local role authenticated;
select set_config('request.jwt.claims',public.v31_test_claims('00000000-0000-4000-8000-000000000001',true),true);
do $$begin
 begin perform public.v31_remove_officer('kmc','00000000-0000-4000-8000-000000000002','test removal');raise exception 'Removal with active work allowed';
 exception when raise_exception then if sqlerrm not like 'Reassign or close%' then raise;end if;end;
end$$;
reset role;
update public.department_work_orders set status='verified';
set local role authenticated;
select set_config('request.jwt.claims',public.v31_test_claims('00000000-0000-4000-8000-000000000001',true),true);
do $$begin if public.v31_remove_officer('kmc','00000000-0000-4000-8000-000000000002','test removal')->>'status'<>'revoked' then raise exception 'Officer not removed';end if;end$$;
reset role;
do $$begin
 if not exists(select 1 from public.department_work_orders where status='verified') or not exists(select 1 from public.access_audit_log where action='access_revoked') then raise exception 'Removal destroyed history or missed audit';end if;
 begin insert into public.department_work_orders(officer_id,department_id,status) values('00000000-0000-4000-8000-000000000002','kmc','assigned');raise exception 'Revoked officer assignment allowed';exception when insufficient_privilege then null;end;
end$$;
rollback;
