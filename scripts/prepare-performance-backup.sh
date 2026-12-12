#!/usr/bin/env bash
# Not called by build/deploy hooks. Run only after explicit backup approval.
# Reads PostgreSQL only. Credentials belong in private PGSERVICE/PGPASSFILE configuration.
set -euo pipefail
umask 077
if [[ "${APPROVED_DATABASE_BACKUP:-}" != '1' ]]; then
  echo 'No backup performed: explicit approval and APPROVED_DATABASE_BACKUP=1 are required.' >&2
  exit 2
fi
: "${PGSERVICE:?Configure an operator-verified private PostgreSQL service first.}"
if [[ ! "$PGSERVICE" =~ ^[a-zA-Z0-9_.-]+$ ]]; then
  echo 'PGSERVICE must be a service name, not a connection URI or credential.' >&2
  exit 2
fi
if [[ $# != 1 || "$1" != /* || -e "$1" || -L "$1" ]]; then
  echo 'Provide a NEW absolute backup directory on encrypted storage; its parent must exist.' >&2
  exit 2
fi
for tool in psql pg_dump pg_restore; do
  command -v "$tool" >/dev/null || { echo "Missing PostgreSQL client: $tool" >&2; exit 2; }
done
release_root="$(cd "$(dirname "$0")/.." && pwd -P)"
backup_parent="$(cd "$(dirname "$1")" && pwd -P)"
case "$backup_parent/" in "$release_root/"*) echo 'Backups must be outside the repository.' >&2; exit 2;; esac
mkdir -m 700 "$1"
backup_dir="$(cd "$1" && pwd -P)"
# Explicit connection options override service defaults: verify TLS and force read-only source sessions.
# The argument contains a service NAME and safe options; never an inline URI or password.
conninfo="service=$PGSERVICE sslmode=verify-full options='-c default_transaction_read_only=on -c lock_timeout=5000'"
psql --dbname="$conninfo" -X -v ON_ERROR_STOP=1 -f "$release_root/supabase/checks/015_inquiry_preflight.sql" > "$backup_dir/preflight.txt"
psql --dbname="$conninfo" -X -A -t -v ON_ERROR_STOP=1 -c "select pg_get_functiondef('public.submit_inquiry(jsonb,text)'::regprocedure);" > "$backup_dir/submit_inquiry.before.sql"
pg_dump --dbname="$conninfo" --format=custom --file="$backup_dir/database.dump"
pg_restore --list "$backup_dir/database.dump" > "$backup_dir/archive-contents.txt"
(
  cd "$backup_dir"
  if command -v sha256sum >/dev/null; then
    sha256sum database.dump submit_inquiry.before.sql preflight.txt > SHA256SUMS
  else
    shasum -a 256 database.dump submit_inquiry.before.sql preflight.txt > SHA256SUMS
  fi
)
printf '%s\n' 'Database export complete; archive listing and checksums created. Restore rehearsal is still required.'
printf '%s\n' 'This archive does not back up Storage file contents, project settings, role passwords or encryption root keys.'
