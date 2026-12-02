#!/bin/bash
# Build the repository in the current directory into <file>.tar.gz for receive.sh.
set -euo pipefail
out=$(realpath -m "${1:?usage: build.sh <output.tar.gz>}")
tmp=$(mktemp -d)
trap 'command rm -rf "$tmp"' EXIT
pnpm install --frozen-lockfile
pnpm --filter @matrummet/shared build
pnpm --filter @matrummet/web build
pnpm deploy --filter @matrummet/image-service --prod --legacy "$tmp/image-service"
cp -r apps/web/.output "$tmp/web"
cp -r flyway/sql "$tmp/sql"

# Same as production: Playwright cannot be bundled (recipe import needs it).
version=$(cd apps/web && node -p 'require("playwright/package.json").version')
mkdir "$tmp/pw"
(cd "$tmp/pw" && npm init -y --silent >/dev/null && npm install --no-save --silent "playwright@$version")
mkdir -p "$tmp/web/server/node_modules"
cp -r "$tmp/pw/node_modules/playwright" "$tmp/pw/node_modules/playwright-core" "$tmp/web/server/node_modules/"
tar -czf "$out" -C "$tmp" web image-service sql
