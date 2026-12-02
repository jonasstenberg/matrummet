#!/bin/bash
# One-time server setup for dev.matrummet.se. Run as root from this directory on the VPS.
# Safe to re-run: it only adds what is missing and never replaces existing secrets.
# Nothing here touches production's database, files, services or sudo rules.
set -euo pipefail
[ -z "${1:-}" ] || set -- "$(realpath "$1")"
cd "$(dirname "$0")"
umask 077

ROOT=/opt/matrummet-dev
PG_PORT=5434
NODE_VERSION=24.16.0

id matrummet-dev >/dev/null 2>&1 || useradd --system --home-dir $ROOT --shell /usr/sbin/nologin matrummet-dev
# Owns the deployed files and receives new ones; its SSH key only runs receive.sh.
id matrummet-dev-deploy >/dev/null 2>&1 || useradd --system --create-home --home-dir /var/lib/matrummet-dev-deploy --shell /bin/sh matrummet-dev-deploy
install -d -m 755 $ROOT $ROOT/bin
install -d -m 755 -o matrummet-dev-deploy -g matrummet-dev-deploy $ROOT/web $ROOT/image-service $ROOT/flyway
install -d -m 700 -o matrummet-dev-deploy -g matrummet-dev-deploy $ROOT/incoming
chown -hR matrummet-dev-deploy:matrummet-dev-deploy $ROOT/web $ROOT/image-service $ROOT/flyway
install -d -m 750 -o matrummet-dev -g matrummet-dev $ROOT/uploads
install -d -m 700 $ROOT/env

# Own Node: the system one is shared with production and older than the app needs.
if [ ! -x $ROOT/node/bin/node ]; then
  tmp=$(mktemp -d)
  file=node-v$NODE_VERSION-linux-x64.tar.xz
  curl -fsSL -o "$tmp/$file" https://nodejs.org/dist/v$NODE_VERSION/$file
  curl -fsSL https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt | grep " $file\$" > "$tmp/sum"
  (cd "$tmp" && sha256sum -c sum)
  install -d -m 755 $ROOT/node
  tar -xJf "$tmp/$file" -C $ROOT/node --strip-components=1 --no-same-owner
  chmod -R go+rX $ROOT/node
  command rm -rf "$tmp"
fi

# Own Postgres cluster: roles are shared by all databases in a cluster, so a
# dev database next to production's could change production's roles.
if ! pg_lsclusters -h | awk '{print $1"/"$2}' | grep -qx 18/dev; then
  (umask 022; cd /; pg_createcluster 18 dev --port $PG_PORT -- --auth-local=peer --auth-host=scram-sha-256)
fi
# listen_addresses stays at its default, localhost
pg_conftool 18 dev remove listen_addresses
pg_conftool 18 dev set shared_buffers 64MB
pg_conftool 18 dev set max_connections 40
systemctl daemon-reload   # Debian's generator starts every cluster marked "auto" at boot
systemctl is-active --quiet postgresql@18-dev || systemctl start postgresql@18-dev

psql_dev() { (cd / && sudo -u postgres psql -v ON_ERROR_STOP=1 -qAt -p $PG_PORT "$@"); }
[ "$(psql_dev -d postgres -c 'show cluster_name')" = 18/dev ] || { echo "port $PG_PORT is not the dev cluster"; exit 1; }

if [ ! -f $ROOT/env/db.env ]; then
  pw=$(openssl rand -hex 24)
  # Same rights as production's role. reset-db.sh builds the tables.
  echo "CREATE ROLE matrummet LOGIN BYPASSRLS PASSWORD '$pw';" | psql_dev -d postgres
  psql_dev -d postgres -c "CREATE DATABASE matrummet OWNER matrummet TEMPLATE template0 ENCODING 'UTF8'"
  echo "FLYWAY_PASSWORD=$pw" > $ROOT/env/db.env
fi
pw=$(sed -n 's/^FLYWAY_PASSWORD=//p' $ROOT/env/db.env)

if [ ! -f $ROOT/env/web.env ]; then
  jwt=$(openssl rand -hex 32); pgjwt=$(openssl rand -hex 32)
  cat > $ROOT/env/web.env <<EOF
NODE_ENV=production
HOST=127.0.0.1
PORT=3013
APP_URL=https://dev.matrummet.se
POSTGREST_URL=http://127.0.0.1:4446
IMAGE_SERVICE_URL=http://127.0.0.1:4016
JWT_SECRET=$jwt
POSTGREST_JWT_SECRET=$pgjwt
CRON_SECRET=$(openssl rand -hex 32)
EOF
  cat > $ROOT/env/image.env <<EOF
NODE_ENV=production
PORT=4016
POSTGREST_URL=http://127.0.0.1:4446
DATABASE_URL=postgres://matrummet:$pw@127.0.0.1:$PG_PORT/matrummet
DATA_FILES_DIR=$ROOT/uploads
JWT_SECRET=$jwt
EOF
  cat > $ROOT/env/postgrest.env <<EOF
PGRST_DB_URI=postgres://matrummet:$pw@127.0.0.1:$PG_PORT/matrummet
PGRST_DB_SCHEMAS=public
PGRST_DB_ANON_ROLE=anon
PGRST_DB_PRE_REQUEST=pre_request
PGRST_JWT_SECRET=$pgjwt
PGRST_JWT_ROLE_CLAIM_KEY=.role
PGRST_OPENAPI_MODE=follow-privileges
PGRST_SERVER_HOST=127.0.0.1
PGRST_SERVER_PORT=4446
PGRST_DB_MAX_ROWS=1000
PGRST_DB_POOL=8
EOF
fi

if [ ! -f /etc/nginx/matrummet-dev.htpasswd ]; then
  site=$(openssl rand -hex 8)
  printf '%s\n' "$site" | htpasswd -i -B -c /etc/nginx/matrummet-dev.htpasswd dev
  chown root:www-data /etc/nginx/matrummet-dev.htpasswd
  chmod 640 /etc/nginx/matrummet-dev.htpasswd
  printf 'user: dev\npassword: %s\n' "$site" > $ROOT/env/site-login.txt
fi

install -m 755 activate.sh receive.sh $ROOT/bin/
visudo -cqf sudoers
install -m 440 sudoers /etc/sudoers.d/matrummet-dev-deploy

# Optional: setup.sh <public key file> installs the CI deploy key.
if [ -n "${1:-}" ]; then
  home=/var/lib/matrummet-dev-deploy
  install -d -m 700 -o matrummet-dev-deploy -g matrummet-dev-deploy $home/.ssh
  printf 'restrict,command="%s/bin/receive.sh" %s\n' "$ROOT" "$(cat "$1")" > $home/.ssh/authorized_keys
  chown matrummet-dev-deploy: $home/.ssh/authorized_keys
fi

install -m 644 matrummet-dev.service matrummet-dev-image.service postgrest-matrummet-dev.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable -q matrummet-dev matrummet-dev-image postgrest-matrummet-dev

# Put the old state back if nginx rejects the result, so other sites can still reload.
site=/etc/nginx/sites-enabled/dev.matrummet.se
backup=
if [ -f $site ]; then backup=$(mktemp); cp $site "$backup"; fi
install -m 644 nginx.conf $site
if nginx -t; then
  systemctl reload nginx
else
  if [ -n "$backup" ]; then cp "$backup" $site; else command rm -f $site; fi
  echo "nginx rejected the dev config; it was undone"; exit 1
fi
echo "Setup done. Site login: $ROOT/env/site-login.txt"
