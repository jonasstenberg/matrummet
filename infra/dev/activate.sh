#!/bin/bash
# Migrate the dev database and restart the dev services. Installed by setup.sh
# to /opt/matrummet-dev/bin; run as root after new files have been copied in.
set -euo pipefail
ROOT=/opt/matrummet-dev
PG_PORT=5434
cd $ROOT/flyway

psql_dev() { (cd / && sudo -u postgres psql -v ON_ERROR_STOP=1 -qAt -p $PG_PORT "$@"); }
[ "$(psql_dev -d postgres -c 'show cluster_name')" = 18/dev ] || { echo "port $PG_PORT is not the dev cluster"; exit 1; }

# V1 disables system triggers, which needs a superuser, so an empty database is
# built as one. Later migrations run with the same rights as in production.
drop_rights() { psql_dev -d postgres -c 'ALTER ROLE matrummet NOSUPERUSER NOCREATEROLE'; }
trap drop_rights EXIT
drop_rights
first=
if [ -z "$(psql_dev -d matrummet -c "select to_regclass('public.recipes')")" ]; then
  first=1
  psql_dev -d postgres -c 'ALTER ROLE matrummet SUPERUSER'
fi

# Not run-flyway.sh: it is hardcoded to the production database.
(set -a; . $ROOT/env/db.env
 flyway -q -url=jdbc:postgresql://127.0.0.1:$PG_PORT/matrummet -user=matrummet \
   -locations=filesystem:$ROOT/flyway/sql migrate) > $ROOT/migrate.log 2>&1 \
  || { grep -vE '^WARNING: DB: no privileges' $ROOT/migrate.log | tail -30; exit 1; }
[ -z "$first" ] || psql_dev -d matrummet -c 'REFRESH MATERIALIZED VIEW recipe_ingredient_summary'

systemctl restart postgrest-matrummet-dev matrummet-dev-image matrummet-dev
for _ in $(seq 30); do
  if curl -fsS -o /dev/null http://127.0.0.1:3013/ 2>/dev/null &&
     curl -fsS -o /dev/null http://127.0.0.1:4016/health 2>/dev/null &&
     curl -fsS -o /dev/null http://127.0.0.1:4446/ 2>/dev/null; then
    echo "Dev services are up"; exit 0
  fi
  sleep 1
done
echo "Dev services did not come up"
journalctl -u matrummet-dev -u matrummet-dev-image -u postgrest-matrummet-dev -n 40 --no-pager
exit 1
