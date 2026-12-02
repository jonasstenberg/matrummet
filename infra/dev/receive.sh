#!/bin/bash
# Receive a build as a tar.gz on stdin and activate it. Runs as matrummet-dev-deploy,
# whose SSH key can start this script and nothing else.
set -euo pipefail
umask 022
ROOT=/opt/matrummet-dev
exec 8>"$ROOT/incoming/lock"
flock -w 300 8
next=$ROOT/incoming/next
command rm -rf "$next"
mkdir "$next"
trap 'command rm -rf "$next"' EXIT
timeout 600 head -c 500M | tar -xzf - -C "$next" --no-same-owner --no-same-permissions
for d in web image-service sql; do [ -d "$next/$d" ] || { echo "missing $d in upload"; exit 1; }; done
rsync -rlt --delete "$next/web/" $ROOT/web/.output/
rsync -rlt --delete "$next/image-service/" $ROOT/image-service/
rsync -rlt --delete "$next/sql/" $ROOT/flyway/sql/
sudo -n $ROOT/bin/activate.sh
