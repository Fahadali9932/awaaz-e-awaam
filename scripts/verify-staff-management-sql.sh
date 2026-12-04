#!/usr/bin/env bash
set -euo pipefail
name="awaaz-v31-sql-${GITHUB_RUN_ID:-local}-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker run --rm -d --name "$name" -e POSTGRES_PASSWORD=isolated_test_only postgres:16-alpine >/dev/null
for i in $(seq 1 60); do
  if docker exec "$name" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  if [ "$i" = 60 ]; then echo "Disposable database failed to start"; exit 1; fi
  sleep 1
done
for source in supabase/tests/v31_fixture.sql supabase/operations/v31_staff_management.sql supabase/tests/v31_staff_management_security.sql; do
  docker exec -i "$name" psql -X -U postgres -v ON_ERROR_STOP=1 < "$source"
done
echo "PASS: disposable PostgreSQL staff-management lifecycle and authorization tests"
