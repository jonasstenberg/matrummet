#!/bin/bash
# Build a branch and put it on dev.matrummet.se from your own machine.
# Usage: infra/dev/deploy.sh <branch> [user@server]
# Builds in a temporary worktree, so your checkout is left alone.
set -euo pipefail
REF=${1:?usage: deploy.sh <branch> [user@server]}
HOST=${2:-37.27.181.252}
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(git -C "$HERE" rev-parse --show-toplevel)
tmp=$(mktemp -d)
trap 'git -C "$REPO" worktree remove --force "$tmp/src" >/dev/null 2>&1 || true; command rm -rf "$tmp"' EXIT
git -C "$REPO" worktree add -q --detach "$tmp/src" "$REF"
(cd "$tmp/src" && "$HERE/build.sh" "$tmp/build.tar.gz")
ssh "$HOST" 'sudo -n -u matrummet-dev-deploy /opt/matrummet-dev/bin/receive.sh' < "$tmp/build.tar.gz"
echo "Deployed $REF ($(git -C "$tmp/src" rev-parse --short HEAD)) to https://dev.matrummet.se"
