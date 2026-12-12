#!/usr/bin/env bash
set -euo pipefail
name="awaaz-v31-sql-${GITHUB_RUN_ID:-local}-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker run --rm -d --name "$name" -e POSTGRES_PASSWORD=isolated_test_only postgres:16-alpine >/dev/null
for i in $(seq 1 60); do
  if docker exec -e PGPASSWORD=isolated_test_only "$name" psql -X -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 -Atc "SELECT 1" >/dev/null 2>&1; then break; fi
  if [ "$i" = 60 ]; then echo "Disposable database failed to start"; docker logs "$name"; exit 1; fi
  sleep 1
done
for source in supabase/tests/v31_fixture.sql supabase/operations/v31_staff_management.sql supabase/tests/v31_staff_management_security.sql; do
  docker exec -i "$name" psql -X -U postgres -v ON_ERROR_STOP=1 < "$source"
done
echo "PASS: disposable PostgreSQL staff-management lifecycle and authorization tests"

# Apply V32 between its fixture and assertions in a single disposable transaction.
{ sed '/^-- MIGRATION_INSERT$/,$d' supabase/tests/v32_staff_management_security.sql; cat supabase/operations/v32_compact_staff_pause_attendance.sql; sed -n '/^-- MIGRATION_INSERT$/,$p' supabase/tests/v32_staff_management_security.sql; } | docker exec -i "$name" psql -X -1 -U postgres -v ON_ERROR_STOP=1
echo "PASS: V32 compact IDs, old aliases, and attendance pause"

{ sed '/^-- MIGRATION_INSERT$/,$d' supabase/tests/v35_permanent_officer_credentials_security.sql; cat supabase/operations/v35_permanent_officer_credentials.sql; sed -n '/^-- MIGRATION_INSERT$/,$p' supabase/tests/v35_permanent_officer_credentials_security.sql; } | docker exec -i "$name" psql -X -1 -U postgres -v ON_ERROR_STOP=1
echo "PASS: password-only officer scope and permanent credential reset"

{ sed '/^-- MIGRATION_INSERT$/,$d' supabase/tests/v36_staff_credentials_security.sql; cat supabase/operations/v36_show_staff_credentials.sql; sed -n '/^-- MIGRATION_INSERT$/,$p' supabase/tests/v36_staff_credentials_security.sql; } | docker exec -i "$name" psql -X -1 -U postgres -v ON_ERROR_STOP=1
echo "PASS: V36 scoped credential recovery"

{ sed '/^-- MIGRATION_INSERT$/,$d' supabase/tests/v37_unclassified_security.sql; cat supabase/operations/v37_unclassified_complaints.sql; sed -n '/^-- MIGRATION_INSERT$/,$p' supabase/tests/v37_unclassified_security.sql; } | docker exec -i "$name" psql -X -1 -U postgres -v ON_ERROR_STOP=1
echo "PASS: V37 unclassified complaint privacy and atomic administrator routing"

# Integrated complaint lifecycle: isolate in the same disposable PostgreSQL container.
{ sed '/^-- MIGRATION_INSERT$/,$d' supabase/tests/v38_v40_lifecycle_security.sql; cat supabase/operations/v38_hod_routing_and_transfer.sql supabase/operations/v39_assignment_deadlines_and_citizen_reporting.sql supabase/operations/v40_false_complaint_review_and_service_areas.sql supabase/operations/v41_guest_tracking_work_projection.sql supabase/operations/v42_scoped_active_work_changes.sql supabase/operations/v43_department_scoped_review.sql; sed -n '/^-- MIGRATION_INSERT$/,$p' supabase/tests/v38_v40_lifecycle_security.sql; } | docker exec -i "$name" psql -X -1 -U postgres -v ON_ERROR_STOP=1
echo "PASS: V38-V42 complaint lifecycle and shared scope authorization"

# V55 real database functions with synthetic actors; never uses a hosted project.
{ sed '/^-- MIGRATION_INSERT$/,$d' supabase/tests/v55_lifecycle_security.sql; cat supabase/operations/v55_authoritative_lifecycle.sql; sed -n '/^-- MIGRATION_INSERT$/,$p' supabase/tests/v55_lifecycle_security.sql; } | docker exec -i "$name" psql -X -1 -U postgres -v ON_ERROR_STOP=1
echo "PASS: V55 dual-department dispatch, warning approval, dispute, closure, and scoped rejection"

# Two independent database sessions race to close the same synthetic complaint.
close_sql="SELECT set_config('request.jwt.claims',public.v31_test_claims('00000000-0000-4000-8000-000000000001',true),false); SELECT public.v55_close_complaint('kmc','55000000-0000-4000-8000-000000000031','Citizen response window elapsed and evidence was verified.');"
docker exec "$name" psql -X -U postgres -v ON_ERROR_STOP=1 -c "$close_sql" & first=$!
docker exec "$name" psql -X -U postgres -v ON_ERROR_STOP=1 -c "$close_sql" & second=$!
wait "$first"; wait "$second"
docker exec "$name" psql -X -U postgres -v ON_ERROR_STOP=1 -c "DO \$\$ BEGIN IF (SELECT count(*) FROM public.complaint_audit_logs WHERE complaint_id='55000000-0000-4000-8000-000000000031' AND action='hod_final_closure')<>1 OR (SELECT status FROM public.complaints WHERE id='55000000-0000-4000-8000-000000000031')<>'resolved' THEN RAISE EXCEPTION 'Concurrent closure duplicated or lost transition'; END IF; END \$\$;"
echo "PASS: V55 simultaneous final closure is idempotent"

# V56A uses synthetic accounts and a disposable PostgreSQL container only.
{ sed '/^-- MIGRATION_INSERT$/,$d' supabase/tests/v56a_security_foundation.sql; cat supabase/operations/v56a_security_foundation.sql; sed -n '/^-- MIGRATION_INSERT$/,$p' supabase/tests/v56a_security_foundation.sql; } | docker exec -i "$name" psql -X -1 -U postgres -v ON_ERROR_STOP=1
echo "PASS: V56A live session checks, one-time credential delivery, narrative boundary"

# Test quota helper implementation and privilege boundaries; hosted RPCs are verified after deploy.
{ sed '/^CREATE OR REPLACE FUNCTION public.get_guest_complaint_status/,$d' supabase/operations/v56b_api_abuse_limits.sql; cat supabase/tests/v56b_api_abuse_limits.sql; } | docker exec -i "$name" psql -X -1 -U postgres -v ON_ERROR_STOP=1
echo "PASS: V56B bounded quota, expiry, and private grants"

# Isolated V56C suite runs the complete deployed migration with synthetic actors.
{ sed '/^-- MIGRATION_INSERT$/,$d' supabase/tests/v56c_session_boundaries.sql; cat supabase/operations/v56c_session_and_edge_boundaries.sql; sed -n '/^-- MIGRATION_INSERT$/,$p' supabase/tests/v56c_session_boundaries.sql; } | docker exec -i "$name" psql -X -1 -U postgres -v ON_ERROR_STOP=1
echo "PASS: V56C restrictive session policy and service-only quota"

# V56E exact function definitions and negative tests in the disposable database.
{ sed '/^-- MIGRATION_INSERT$/,$d' supabase/tests/v56e_legacy_rpc_guards.sql; cat supabase/operations/v56e_legacy_rpc_guards.sql; sed -n '/^-- MIGRATION_INSERT$/,$p' supabase/tests/v56e_legacy_rpc_guards.sql; } | docker exec -i "$name" psql -X -1 -U postgres -v ON_ERROR_STOP=1
echo "PASS: V56E revoked-session and legacy RPC guards"

# V57 one-roundtrip staff authentication functions and transactional regression.
# V57c keeps the exposed PostgREST wrapper SECURITY INVOKER and private schema isolated.
{ printf '%s\\n' 'ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS email text;' 'UPDATE auth.users u SET email=p.email FROM public.profiles p WHERE p.id=u.id;' 'ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name text;' 'INSERT INTO auth.users(id,email) VALUES('\''00000000-0000-4000-8000-000000000006'\'','\''admin@example.invalid'\'') ON CONFLICT(id) DO UPDATE SET email=EXCLUDED.email;' 'INSERT INTO public.profiles(id,role,email,full_name) VALUES('\''00000000-0000-4000-8000-000000000006'\'','\''main_admin'\'','\''admin@example.invalid'\'','\''Synthetic admin'\'') ON CONFLICT(id) DO UPDATE SET role=EXCLUDED.role,email=EXCLUDED.email,full_name=EXCLUDED.full_name;'; sed '/^-- MIGRATION_INSERT$/,$d' supabase/tests/v57_single_roundtrip_staff_auth.sql; cat supabase/tests/v57_local_staff_auth_dependencies.sql; cat supabase/operations/v57_single_roundtrip_staff_auth.sql; cat supabase/operations/v57b_staff_identity_invoker_wrapper.sql; cat supabase/operations/v57c_dedicated_identity_schema.sql; sed -n '/^-- MIGRATION_INSERT$/,$p' supabase/tests/v57_single_roundtrip_staff_auth.sql; } | docker exec -i "$name" psql -X -U postgres -v ON_ERROR_STOP=1
echo "PASS: V57 consolidated staff login quotas and live-session identity gates"
