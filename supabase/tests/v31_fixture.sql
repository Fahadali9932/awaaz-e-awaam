-- Disposable local PostgreSQL only. Never run this fixture on a deployed Supabase database.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema extensions;
create extension pgcrypto with schema extensions;
create schema vault;
create table auth.users(id uuid primary key,encrypted_password text,last_sign_in_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid not null,aal text,created_at timestamptz,not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
grant usage on schema auth to authenticated,service_role,anon;
grant execute on function auth.jwt(),auth.uid() to authenticated,service_role,anon;
-- Vault-shaped encrypted fixture. Production uses the installed Supabase Vault extension.
create table vault.secrets(id uuid primary key default gen_random_uuid(),secret bytea not null);
create function vault.create_secret(p_secret text,p_name text,p_description text) returns uuid language plpgsql as $$
declare sid uuid;begin insert into vault.secrets(secret) values(extensions.pgp_sym_encrypt(p_secret,'fixture-encryption-only')) returning id into sid;return sid;end$$;
create view vault.decrypted_secrets as select id,extensions.pgp_sym_decrypt(secret,'fixture-encryption-only') decrypted_secret from vault.secrets;
create table public.departments(id text primary key,is_active boolean not null);
create table public.profiles(id uuid primary key,role text not null,email text);
create table public.department_memberships(id uuid primary key default gen_random_uuid(),department_id text references public.departments(id),user_id uuid references public.profiles(id),staff_role text,status text,must_change_password boolean not null default false,employee_id text,staff_username text unique,updated_at timestamptz default now(),revoked_by uuid,revoked_at timestamptz,revocation_reason text,unique(department_id,user_id),unique(department_id,employee_id));
create table public.officer_profile_details(user_id uuid,department_id text,employee_id text,updated_at timestamptz default now());
create table public.department_work_orders(id uuid primary key default gen_random_uuid(),officer_id uuid,department_id text,status text);
create table public.department_access_requests(user_id uuid,department_id text,status text,updated_at timestamptz default now());
create table public.access_audit_log(action text,target_user_id uuid,target_email text,department_id text,actor_id uuid,details jsonb);
insert into public.departments values ('kmc',true),('kwsc',true);
insert into public.profiles values
 ('00000000-0000-4000-8000-000000000001','department_staff','head@example.invalid'),
 ('00000000-0000-4000-8000-000000000002','department_staff','officer@example.invalid'),
 ('00000000-0000-4000-8000-000000000003','department_staff','other@example.invalid'),
 ('00000000-0000-4000-8000-000000000004','department_staff','otherhead@example.invalid'),
 ('00000000-0000-4000-8000-000000000005','citizen','citizen@example.invalid');
insert into auth.users select id,extensions.crypt('test-only-unused-key-12345',extensions.gen_salt('bf',4)),null from public.profiles;
insert into public.department_memberships(id,department_id,user_id,staff_role,status,must_change_password,employee_id,staff_username) values
 ('10000000-0000-4000-8000-000000000001','kmc','00000000-0000-4000-8000-000000000001','head','active',false,'head-1','kmc-head-1'),
 ('10000000-0000-4000-8000-000000000002','kmc','00000000-0000-4000-8000-000000000002','officer','active',true,'off-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','kmc-off-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),
 ('10000000-0000-4000-8000-000000000003','kwsc','00000000-0000-4000-8000-000000000003','officer','active',true,'off-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','kwsc-off-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'),
 ('10000000-0000-4000-8000-000000000004','kwsc','00000000-0000-4000-8000-000000000004','head','active',false,'head-2','kwsc-head-2');
insert into public.officer_profile_details(user_id,department_id,employee_id) values('00000000-0000-4000-8000-000000000002','kmc','off-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
insert into auth.sessions select ('20000000-0000-4000-8000-'||right(id::text,12))::uuid,id,'aal2',now()-interval '30 seconds',now()+interval '1 hour' from public.profiles;
-- Test helper emits simulated signed claims; this does not exist in production.
create function public.v31_test_claims(p_user uuid,p_fresh boolean,p_aal text default 'aal2') returns text language sql as $$
 select jsonb_build_object('sub',p_user,'role','authenticated','aal',p_aal,'session_id',('20000000-0000-4000-8000-'||right(p_user::text,12)), 'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',floor(extract(epoch from now()-case when p_fresh then interval '1 second' else interval '10 minutes' end)))))::text
$$;
