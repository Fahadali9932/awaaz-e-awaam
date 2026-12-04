-- V31 staff management: reviewed deployment candidate. Apply only after disposable SQL tests pass.
-- No officer account is automatically renamed, removed, or password-reset.
-- Local dates are Asia/Karachi; Friday is a fixed weekly off day.
create schema if not exists app_private;

create table app_private.v31_officer_schedule (
 membership_id uuid not null references public.department_memberships(id) on delete cascade,
 effective_date date not null, cutoff time not null check (extract(second from cutoff)=0),
 updated_by uuid, updated_at timestamptz not null default now(),
 primary key(membership_id,effective_date)
);
create table app_private.v31_officer_attendance (
 membership_id uuid not null references public.department_memberships(id) on delete cascade,
 attendance_date date not null, first_login_at timestamptz not null, cutoff time not null,
 primary key(membership_id,attendance_date)
);
create table app_private.v31_officer_audit (
 id bigint generated always as identity primary key,
 actor_id uuid not null, membership_id uuid not null, department_id text not null,
 action text not null, details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
-- Only unused temporary bootstrap keys, encrypted in Supabase Vault, never personal passwords.
create table app_private.v31_officer_key_escrow (
 membership_id uuid primary key references public.department_memberships(id) on delete cascade,
 secret_id uuid not null unique, issued_at timestamptz not null,
 expires_at timestamptz not null, password_fingerprint text not null
);
alter table app_private.v31_officer_schedule enable row level security;
alter table app_private.v31_officer_attendance enable row level security;
alter table app_private.v31_officer_audit enable row level security;
alter table app_private.v31_officer_key_escrow enable row level security;
revoke all on app_private.v31_officer_schedule,app_private.v31_officer_attendance,app_private.v31_officer_audit,app_private.v31_officer_key_escrow from public,anon,authenticated;

-- Ensure that a signed access token is bound to a still-existing AAL2 Auth session.
create function app_private.v31_require_actor(p_department text,p_role text,p_fresh boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); claims jsonb:=auth.jwt(); mid uuid;
begin
 if actor is null or coalesce(claims->>'aal','')<>'aal2' or not exists(
   select 1 from auth.sessions s where s.id::text=claims->>'session_id' and s.user_id=actor
     and s.aal::text='aal2' and (s.not_after is null or s.not_after>now())
 ) then raise exception 'Authenticated staff session required.' using errcode='42501'; end if;
 select m.id into mid from public.department_memberships m
 join public.departments d on d.id=m.department_id join public.profiles p on p.id=m.user_id
 where m.user_id=actor and m.department_id=p_department and m.status='active'
   and m.staff_role=p_role and d.is_active and p.role='department_staff';
 if mid is null then raise exception 'Department authorization required.' using errcode='42501'; end if;
 if p_fresh and not exists(select 1 from jsonb_array_elements(
   case when jsonb_typeof(claims->'amr')='array' then claims->'amr' else '[]'::jsonb end
 ) a where a->>'method'='totp' and
   case when a->>'timestamp' ~ '^[0-9]{1,12}$' then (a->>'timestamp')::numeric between extract(epoch from now())-120 and extract(epoch from now())+5 else false end
 ) then raise exception 'Verify a fresh authenticator code.' using errcode='42501'; end if;
 return mid;
end $$;
revoke all on function app_private.v31_require_actor(text,text,boolean) from public,anon,authenticated,service_role;

create function app_private.v31_target(p_department text,p_target uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare mid uuid;
begin
 select m.id into mid from public.department_memberships m join public.profiles p on p.id=m.user_id
 where m.department_id=p_department and m.user_id=p_target and m.staff_role='officer'
 and m.status in ('active','suspended') and p.role='department_staff' for update of m;
 if mid is null then raise exception 'Officer not found in this department.' using errcode='42501'; end if;
 return mid;
end $$;
revoke all on function app_private.v31_target(text,uuid) from public,anon,authenticated,service_role;

create function app_private.v31_init_schedule() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.staff_role='officer' and not exists(select 1 from app_private.v31_officer_schedule where membership_id=new.id) then
   insert into app_private.v31_officer_schedule(membership_id,effective_date,cutoff)
   values(new.id,(now() at time zone 'Asia/Karachi')::date,time '10:00') on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function app_private.v31_init_schedule() from public,anon,authenticated,service_role;
create trigger v31_init_officer_schedule after insert or update of staff_role on public.department_memberships
for each row execute function app_private.v31_init_schedule();
insert into app_private.v31_officer_schedule(membership_id,effective_date,cutoff)
select id,(now() at time zone 'Asia/Karachi')::date,time '10:00'
from public.department_memberships where staff_role='officer' and status in ('active','suspended') on conflict do nothing;

create function app_private.v31_drop_key(p_membership uuid) returns void
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 delete from app_private.v31_officer_key_escrow where membership_id=p_membership returning secret_id into sid;
 if sid is not null then delete from vault.secrets where id=sid; end if;
end $$;
revoke all on function app_private.v31_drop_key(uuid) from public,anon,authenticated,service_role;

-- Bounded, lazy purge: expired/used/replaced bootstrap secrets cannot be read, and
-- are physically removed during subsequent operations. No personal password is escrowed.
create function app_private.v31_prune_keys() returns void
language plpgsql security definer set search_path='' as $$
declare mid uuid;
begin
 for mid in select e.membership_id from app_private.v31_officer_key_escrow e
 join public.department_memberships m on m.id=e.membership_id join auth.users u on u.id=m.user_id
 where e.expires_at<=now() or not m.must_change_password or m.status='revoked'
 or u.last_sign_in_at>=e.issued_at
 or e.password_fingerprint is distinct from encode(sha256(convert_to(u.encrypted_password,'UTF8')),'hex')
 order by e.expires_at limit 32 for update of e skip locked
 loop perform app_private.v31_drop_key(mid); end loop;
end $$;
revoke all on function app_private.v31_prune_keys() from public,anon,authenticated,service_role;

create function public.v31_record_officer_attendance(p_department text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare mid uuid; day date:=(now() at time zone 'Asia/Karachi')::date; first_at timestamptz; session_at timestamptz; due time;
begin
 mid:=app_private.v31_require_actor(p_department,'officer',false);
 perform app_private.v31_drop_key(mid);
 if extract(isodow from day)=5 then return jsonb_build_object('status','off'); end if;
 select created_at into session_at from auth.sessions where id::text=auth.jwt()->>'session_id' and user_id=auth.uid();
 if (session_at at time zone 'Asia/Karachi')::date is distinct from day then
   return jsonb_build_object('status','fresh_sign_in_required');
 end if;
 -- The earliest verified TOTP time in this session is signed by Auth, not supplied by the browser.
 select min(to_timestamp((a->>'timestamp')::double precision)) into first_at
 from jsonb_array_elements(case when jsonb_typeof(auth.jwt()->'amr')='array' then auth.jwt()->'amr' else '[]'::jsonb end) a
 where a->>'method'='totp' and case when a->>'timestamp' ~ '^[0-9]{1,12}$' then
   (a->>'timestamp')::numeric between extract(epoch from session_at)-30 and extract(epoch from now())+5 else false end;
 if first_at is null or (first_at at time zone 'Asia/Karachi')::date<>day then
   return jsonb_build_object('status','fresh_sign_in_required');
 end if;
 select cutoff into due from app_private.v31_officer_schedule where membership_id=mid and effective_date<=day order by effective_date desc limit 1;
 if due is null then return jsonb_build_object('status','not_scheduled'); end if;
 insert into app_private.v31_officer_attendance(membership_id,attendance_date,first_login_at,cutoff)
 values(mid,day,first_at,due) on conflict(membership_id,attendance_date) do update
 set first_login_at=least(app_private.v31_officer_attendance.first_login_at,excluded.first_login_at)
 returning first_login_at,cutoff into first_at,due;
 return jsonb_build_object('status',case when (first_at at time zone 'Asia/Karachi')::time<=due then 'present' else 'late' end);
end $$;

create function public.v31_set_officer_attendance_time(p_department text,p_target uuid,p_cutoff time) returns jsonb
language plpgsql security definer set search_path='' as $$
declare mid uuid; effective date:=(now() at time zone 'Asia/Karachi')::date+1;
begin
 perform app_private.v31_require_actor(p_department,'head',false);
 mid:=app_private.v31_target(p_department,p_target);
 if p_cutoff is null or extract(second from p_cutoff)<>0 or p_cutoff>=time '24:00' then raise exception 'Enter a valid attendance time.'; end if;
 insert into app_private.v31_officer_schedule(membership_id,effective_date,cutoff,updated_by)
 values(mid,effective,p_cutoff,auth.uid()) on conflict(membership_id,effective_date)
 do update set cutoff=excluded.cutoff,updated_by=excluded.updated_by,updated_at=now();
 insert into app_private.v31_officer_audit(actor_id,membership_id,department_id,action,details)
 values(auth.uid(),mid,p_department,'attendance_time_changed',jsonb_build_object('effective_date',effective,'cutoff',p_cutoff));
 return jsonb_build_object('success',true,'effectiveDate',effective);
end $$;

create function public.v31_officer_attendance_summary(p_department text,p_target uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare mid uuid; day date:=(now() at time zone 'Asia/Karachi')::date; local_now time:=(now() at time zone 'Asia/Karachi')::time;
 start_day date; due time; next_due time; member_status text; entries jsonb;
begin
 perform app_private.v31_require_actor(p_department,'head',false);
 mid:=app_private.v31_target(p_department,p_target);
 select status into member_status from public.department_memberships where id=mid;
 select min(effective_date) into start_day from app_private.v31_officer_schedule where membership_id=mid;
 select cutoff into due from app_private.v31_officer_schedule where membership_id=mid and effective_date<=day order by effective_date desc limit 1;
 select cutoff into next_due from app_private.v31_officer_schedule where membership_id=mid and effective_date=day+1;
 if start_day is null or due is null then return jsonb_build_object('cutoff',null,'nextCutoff',null,'days','[]'::jsonb); end if;
 select coalesce(jsonb_agg(jsonb_build_object('date',x.d,'cutoff',to_char(coalesce(a.cutoff,s.cutoff)::interval,'HH24:MI'),
 'checkIn',case when a.first_login_at is null then null else to_char(a.first_login_at at time zone 'Asia/Karachi','HH24:MI') end,
 'status',case when extract(isodow from x.d)=5 then 'off'
   when a.first_login_at is not null then case when (a.first_login_at at time zone 'Asia/Karachi')::time<=a.cutoff then 'present' else 'late' end
   when x.d=day and member_status<>'active' then 'inactive'
   when x.d=day and local_now<=s.cutoff then 'pending'
   else 'absent' end) order by x.d desc),'[]'::jsonb) into entries
 from (select g::date d from generate_series(greatest(start_day,day-29)::timestamp,day::timestamp,interval '1 day') g) x
 join lateral (select cutoff from app_private.v31_officer_schedule where membership_id=mid and effective_date<=x.d order by effective_date desc limit 1) s on true
 left join app_private.v31_officer_attendance a on a.membership_id=mid and a.attendance_date=x.d;
 return jsonb_build_object('cutoff',to_char(due::interval,'HH24:MI'),'nextCutoff',case when next_due is null then null else to_char(next_due::interval,'HH24:MI') end,'days',entries);
end $$;

-- The only identifiers shortened are the legacy 32-hex-digit IDs. UUID, email,
-- password and linked complaints remain unchanged. User must distribute new username.
create function public.v31_shorten_officer_id(p_department text,p_target uuid,p_employee_id text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare mid uuid; old_id text; new_username text;
begin
 perform app_private.v31_require_actor(p_department,'head',true);
 mid:=app_private.v31_target(p_department,p_target);
 select employee_id into old_id from public.department_memberships where id=mid;
 if coalesce(old_id,'') !~ '^off-[0-9a-f]{32}$' or coalesce(p_employee_id,'') !~ '^off-[0-9a-hjkmnp-tv-z]{10}$' then
   raise exception 'Only legacy generated IDs can be shortened.'; end if;
 new_username:=p_department||'-'||p_employee_id;
 update public.department_memberships set employee_id=p_employee_id,staff_username=new_username,updated_at=now() where id=mid;
 update public.officer_profile_details set employee_id=p_employee_id,updated_at=now() where user_id=p_target and department_id=p_department;
 insert into app_private.v31_officer_audit(actor_id,membership_id,department_id,action,details)
 values(auth.uid(),mid,p_department,'officer_id_shortened',jsonb_build_object('previous_employee_id',old_id,'employee_id',p_employee_id));
 return jsonb_build_object('success',true,'employeeId',p_employee_id,'staffUsername',new_username);
end $$;

-- Prevent races between removal and assignment/reassignment using a membership row lock.
create function app_private.v31_guard_assignment_target() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.officer_id is not distinct from old.officer_id and new.department_id is not distinct from old.department_id then return new; end if;
 perform id from public.department_memberships where user_id=new.officer_id and department_id=new.department_id
 and staff_role='officer' and status='active' for share;
 if not found then raise exception 'Assignment requires an active officer.' using errcode='42501'; end if;
 return new;
end $$;
revoke all on function app_private.v31_guard_assignment_target() from public,anon,authenticated,service_role;
create trigger v31_assignment_target_guard before insert or update of officer_id,department_id on public.department_work_orders
for each row execute function app_private.v31_guard_assignment_target();

create function public.v31_remove_officer(p_department text,p_target uuid,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare mid uuid; target_email text;
begin
 perform app_private.v31_require_actor(p_department,'head',true);
 mid:=app_private.v31_target(p_department,p_target);
 if length(btrim(coalesce(p_reason,''))) not between 8 and 500 then raise exception 'A reason between 8 and 500 characters is required.'; end if;
 if exists(select 1 from public.department_work_orders where officer_id=p_target and department_id=p_department and status<>'verified') then
   raise exception 'Reassign or close all unfinished work before removing this officer.'; end if;
 perform app_private.v31_drop_key(mid);
 update public.department_memberships set status='revoked',revoked_by=auth.uid(),revoked_at=now(),
   revocation_reason=btrim(p_reason),updated_at=now() where id=mid;
 update public.department_access_requests set status='revoked',updated_at=now()
 where user_id=p_target and department_id=p_department and status='approved';
 select email into target_email from public.profiles where id=p_target;
 insert into public.access_audit_log(action,target_user_id,target_email,department_id,actor_id,details)
 values('access_revoked',p_target,coalesce(target_email,'unknown'),p_department,auth.uid(),jsonb_build_object('membership_id',mid,'reason',btrim(p_reason),'source','hod_personnel_removal'));
 return jsonb_build_object('success',true,'status','revoked');
end $$;

create function public.v31_assert_credential_stepup(p_department text) returns boolean
language plpgsql security definer set search_path='' as $$
begin perform app_private.v31_require_actor(p_department,'head',true); return true; end $$;

-- service_role only: escrow a temporary key just issued by the trusted Edge Function.
-- Verify the current Auth bcrypt hash matches the submitted bootstrap key, preventing
-- concurrent reset/replacement races. Do not expose the hash or log the key.
create function public.v31_store_officer_key(p_department text,p_target uuid,p_key text,p_issued_at timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare mid uuid; sid uuid; pwd text; last_login timestamptz;
begin
 if auth.jwt()->>'role' is distinct from 'service_role' then raise exception 'Service authorization required.' using errcode='42501'; end if;
 mid:=app_private.v31_target(p_department,p_target);
 if p_key is null or length(p_key) not between 15 and 128 or p_issued_at is null or p_issued_at not between now()-interval '5 minutes' and now()+interval '5 seconds' then return false; end if;
 if not exists(select 1 from public.department_memberships where id=mid and must_change_password) then return false; end if;
 select encrypted_password,last_sign_in_at into pwd,last_login from auth.users where id=p_target;
 if pwd is null or (last_login is not null and last_login>=p_issued_at) then return false; end if;
 if extensions.crypt(p_key,pwd) is distinct from pwd then return false; end if;
 perform app_private.v31_drop_key(mid);
 perform app_private.v31_prune_keys();
 sid:=vault.create_secret(p_key,null,'Unused officer bootstrap credential; 24-hour recovery window');
 insert into app_private.v31_officer_key_escrow(membership_id,secret_id,issued_at,expires_at,password_fingerprint)
 values(mid,sid,p_issued_at,p_issued_at+interval '24 hours',encode(sha256(convert_to(pwd,'UTF8')),'hex'));
 return true;
end $$;

create function public.v31_forget_officer_key(p_department text,p_target uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare mid uuid;
begin
 if auth.jwt()->>'role' is distinct from 'service_role' then raise exception 'Service authorization required.' using errcode='42501'; end if;
 select id into mid from public.department_memberships where department_id=p_department and user_id=p_target and staff_role='officer';
 if mid is not null then perform app_private.v31_drop_key(mid); end if;
 return true;
end $$;

create function public.v31_reveal_officer_key(p_department text,p_target uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare mid uuid; k app_private.v31_officer_key_escrow%rowtype; pwd text; last_login timestamptz; key_value text;
begin
 perform app_private.v31_require_actor(p_department,'head',true);
 mid:=app_private.v31_target(p_department,p_target);
 select * into k from app_private.v31_officer_key_escrow where membership_id=mid for update;
 if not found then return jsonb_build_object('available',false); end if;
 select encrypted_password,last_sign_in_at into pwd,last_login from auth.users where id=p_target;
 if k.expires_at<=now() or not exists(select 1 from public.department_memberships where id=mid and must_change_password)
 or (last_login is not null and last_login>=k.issued_at)
 or k.password_fingerprint is distinct from encode(sha256(convert_to(pwd,'UTF8')),'hex') then
   perform app_private.v31_drop_key(mid); return jsonb_build_object('available',false);
 end if;
 select decrypted_secret into key_value from vault.decrypted_secrets where id=k.secret_id;
 if key_value is null then return jsonb_build_object('available',false); end if;
 insert into app_private.v31_officer_audit(actor_id,membership_id,department_id,action)
 values(auth.uid(),mid,p_department,'temporary_key_viewed');
 return jsonb_build_object('available',true,'temporaryAccessKey',key_value,'expiresAt',k.expires_at);
end $$;

-- No public or anonymous execution. Service-only storage/forget cannot be called by a browser.
revoke all on function public.v31_record_officer_attendance(text),public.v31_set_officer_attendance_time(text,uuid,time),public.v31_officer_attendance_summary(text,uuid),public.v31_shorten_officer_id(text,uuid,text),public.v31_remove_officer(text,uuid,text),public.v31_assert_credential_stepup(text),public.v31_reveal_officer_key(text,uuid),public.v31_store_officer_key(text,uuid,text,timestamptz),public.v31_forget_officer_key(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.v31_record_officer_attendance(text),public.v31_set_officer_attendance_time(text,uuid,time),public.v31_officer_attendance_summary(text,uuid),public.v31_shorten_officer_id(text,uuid,text),public.v31_remove_officer(text,uuid,text),public.v31_assert_credential_stepup(text),public.v31_reveal_officer_key(text,uuid) to authenticated;
grant execute on function public.v31_store_officer_key(text,uuid,text,timestamptz),public.v31_forget_officer_key(text,uuid) to service_role;
