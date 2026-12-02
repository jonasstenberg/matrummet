#!/bin/bash
# Build a branch and put it on dev.matrummet.se.
# Usage: infra/dev/deploy.sh <branch> [user@server]
# Builds in a temporary worktree, so your checkout is left alone.
set -euo pipefail
REF=${1:?usage: deploy.sh <branch> [user@server]}
HOST=${2:-37.27.181.252}
ROOT=/opt/matrummet-dev
REPO=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)

tmp=$(mktemp -d)
trap 'git -C "$REPO" worktree remove --force "$tmp/src" >/dev/null 2>&1 || true; command rm -rf "$tmp"' EXIT
git -C "$REPO" worktree add -q --detach "$tmp/src" "$REF"
cd "$tmp/src"
commit=$(git rev-parse --short HEAD)

pnpm install --frozen-lockfile
pnpm --filter @matrummet/shared build
pnpm --filter @matrummet/web build
pnpm deploy --filter @matrummet/image-service --prod --legacy "$tmp/image-service"

# Same as production: Playwright cannot be bundled (recipe import needs it).
version=$(cd apps/web && node -p 'require("playwright/package.json").version')
mkdir "$tmp/pw"
(cd "$tmp/pw" && npm init -y --silent >/dev/null && npm install --no-save --silent "playwright@$version")
mkdir -p apps/web/.output/server/node_modules
cp -r "$tmp/pw/node_modules/playwright" "$tmp/pw/node_modules/playwright-core" apps/web/.output/server/node_modules/

sync() { rsync -az --delete --chown=root:root --chmod=D755,Fgo+r --rsync-path="sudo -n rsync" "$1" "$HOST:$2"; }
sync apps/web/.output/ $ROOT/web/.output/
sync "$tmp/image-service/" $ROOT/image-service/
sync flyway/sql/ $ROOT/flyway/sql/

ssh "$HOST" "sudo -n $ROOT/bin/activate.sh"
echo "Deployed $REF ($commit) to https://dev.matrummet.se"
