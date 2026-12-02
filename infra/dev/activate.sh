#!/bin/bash
# Migrate the dev database and restart the dev services. Runs as root, started
# by receive.sh through sudo. Everything that comes from a branch is handled by
# unprivileged users: this script never runs, copies or reads branch files as root.
set -euo pipefail
ROOT=/opt/matrummet-dev
cd $ROOT/bin
exec 9>/run/matrummet-dev-activate.lock
flock -w 300 9

# Not run-flyway.sh (hardcoded to the production database), and never as root:
# Flyway also executes shell scripts it finds among the migrations.
# An empty database fails here on purpose; see reset-db.sh.
log=$(mktemp)
trap 'command rm -f "$log"' EXIT
set -a; . $ROOT/env/db.env; set +a
if ! runuser -u matrummet-dev -- flyway -q -url=jdbc:postgresql://127.0.0.1:5434/matrummet \
     -user=matrummet -locations=filesystem:$ROOT/flyway/sql migrate > "$log" 2>&1; then
  grep -vE '^WARNING: DB: no privileges' "$log" | tail -30
  exit 1
fi
unset FLYWAY_PASSWORD

systemctl restart postgrest-matrummet-dev matrummet-dev-image matrummet-dev
for _ in $(seq 30); do
  if curl -fsS -o /dev/null http://127.0.0.1:3013/ 2>/dev/null &&
     curl -fsS -o /dev/null http://127.0.0.1:4016/health 2>/dev/null &&
     curl -fsS -o /dev/null http://127.0.0.1:4446/ 2>/dev/null; then
    echo "Dev services are up"; exit 0
  fi
  sleep 1
done
# No log output here: this can end up in public CI logs.
echo "Dev services did not come up. On the server: journalctl -u 'matrummet-dev*' -u postgrest-matrummet-dev"
exit 1
