#!/bin/bash
# Throw away the dev database and build it again. Run by hand as root:
#   sudo bash reset-db.sh <directory with flyway/sql from main>
# V1 disables system triggers, which needs a superuser, so the role is one while
# this runs. A dev superuser can act as the OS user postgres, which also owns
# production's data, so only use migrations you trust and never automate this.
set -euo pipefail
SQL=$(realpath "${1:?usage: reset-db.sh <flyway/sql directory>}")
ROOT=/opt/matrummet-dev
PG_PORT=5434
DB=${DEV_DB:-matrummet}   # another name builds a scratch database, for testing this script
if find "$SQL" -type f ! -name '*.sql' | grep -q .; then echo "only .sql files are allowed in $SQL"; exit 1; fi
psql_dev() { (cd / && sudo -u postgres psql -v ON_ERROR_STOP=1 -qAt -p $PG_PORT "$@"); }
[ "$(psql_dev -d postgres -c 'show cluster_name')" = 18/dev ] || { echo "port $PG_PORT is not the dev cluster"; exit 1; }
read -rp "Delete everything in the dev database \"$DB\"? (yes/no) " answer
[ "$answer" = yes ] || exit 1

tmp=$(mktemp -d)
log=$(mktemp)
trap 'psql_dev -d postgres -c "ALTER ROLE matrummet NOSUPERUSER NOCREATEROLE"; command rm -rf "$tmp" "$log"; systemctl start postgrest-matrummet-dev matrummet-dev-image matrummet-dev' EXIT
cp "$SQL"/*.sql "$tmp"
chown -R matrummet-dev: "$tmp"
systemctl stop matrummet-dev matrummet-dev-image postgrest-matrummet-dev
psql_dev -d postgres -c "DROP DATABASE IF EXISTS $DB WITH (FORCE)"
psql_dev -d postgres -c "CREATE DATABASE $DB OWNER matrummet TEMPLATE template0 ENCODING 'UTF8'"
psql_dev -d postgres -c 'ALTER ROLE matrummet SUPERUSER'
set -a; . $ROOT/env/db.env; set +a
cd "$tmp"
if ! runuser -u matrummet-dev -- flyway -q -url=jdbc:postgresql://127.0.0.1:$PG_PORT/$DB \
     -user=matrummet -locations=filesystem:"$tmp" migrate > "$log" 2>&1; then
  grep -vE '^WARNING: DB: no privileges' "$log" | tail -30
  exit 1
fi
psql_dev -d postgres -c 'ALTER ROLE matrummet NOSUPERUSER NOCREATEROLE'
runuser -u matrummet-dev -- env PGPASSWORD="$FLYWAY_PASSWORD" psql -q -h 127.0.0.1 -p $PG_PORT -U matrummet -d $DB -c 'REFRESH MATERIALIZED VIEW recipe_ingredient_summary'
[ "$DB" != matrummet ] || command rm -f $ROOT/env/test-account.txt
echo "Dev database rebuilt"
