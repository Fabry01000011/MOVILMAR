#!/usr/bin/env bash
# Applies all migrations to a throwaway local PostgreSQL cluster and runs the
# SQL test suite in tests/db. Requires PostgreSQL 15+ server binaries.
#
#   pnpm test:db
#
# For a full Supabase stack use `supabase start` + `supabase db reset` instead.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
WORKDIR="$(mktemp -d)"

# initdb refuses to run as root; use the postgres OS user in that case.
AS_PG=()
if [ "$(id -u)" -eq 0 ]; then
  chown postgres "$WORKDIR"
  AS_PG=(runuser -u postgres --)
fi
PORT="${PG_TEST_PORT:-55432}"

cleanup() {
  "${AS_PG[@]}" "$PG_BIN/pg_ctl" -D "$WORKDIR/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORKDIR"
}
trap cleanup EXIT

"${AS_PG[@]}" "$PG_BIN/initdb" -D "$WORKDIR/data" -U postgres --auth=trust >/dev/null
"${AS_PG[@]}" "$PG_BIN/pg_ctl" -D "$WORKDIR/data" -o "-p $PORT -k $WORKDIR -c listen_addresses=''" -l "$WORKDIR/pg.log" -w start >/dev/null

PSQL=(psql -h "$WORKDIR" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -c "create database movilmar_test" postgres
PSQL+=(-d movilmar_test)

"${PSQL[@]}" -f "$ROOT/tests/db/supabase-stub.sql"
for migration in "$ROOT"/supabase/migrations/*.sql; do
  echo "apply  $(basename "$migration")"
  "${PSQL[@]}" -f "$migration"
done

status=0
for test_file in "$ROOT"/tests/db/*.test.sql; do
  echo "test   $(basename "$test_file")"
  if ! "${PSQL[@]}" -f "$test_file"; then
    status=1
  fi
done

# Concurrency tests open many sessions at once, so they run as shell scripts
# against committed data (after the transactional SQL tests above).
export PGHOST="$WORKDIR" PGPORT="$PORT" PGUSER=postgres PGDATABASE=movilmar_test
for test_script in "$ROOT"/tests/db/*.concurrency.sh; do
  [ -e "$test_script" ] || continue
  echo "test   $(basename "$test_script")"
  if ! bash "$test_script"; then
    status=1
  fi
done

if [ "$status" -eq 0 ]; then echo "db tests passed"; else echo "db tests FAILED"; fi
exit "$status"
