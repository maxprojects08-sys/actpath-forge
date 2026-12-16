#!/usr/bin/env bash
# Deploys the Marketplace listing twin of ActPath: the same code as this folder, under a second Forge app id.
#
# Why: once an app is listed on the Atlassian Marketplace it can no longer be distributed through the developer
# console's installation link. The judged app (the app.id in manifest.yml) keeps its installation link, Teamwork
# Graph connector and query key for the whole judging period; the twin is the app that goes on the Marketplace.
#
#   LISTING_APP_ID=ari:cloud:ecosystem::app/<uuid> ./scripts/deploy-listing-twin.sh
#
# Register the twin once first (in the same Developer Space), from an empty folder:
#   forge register "ActPath EU AI Act" -s <developer-space-id>   # prints the new app id
# Optional: TWG_QUERY_KEY (the twin's own key for the linked-pages query; without it that one source is skipped).
# Prerequisite: the selected PYTHON (or python) has requirements-api.txt installed.
# Credentials come from FORGE_EMAIL / FORGE_API_TOKEN in the environment and are never printed.
set -euo pipefail
cd "$(dirname "$0")/.."
FORGE_SOURCE="$PWD"
REPO_ROOT="$(git rev-parse --show-toplevel)"

: "${LISTING_APP_ID:?Set LISTING_APP_ID to the id of the twin app (ari:cloud:ecosystem::app/<uuid>)}"
JUDGED_APP_ID="$(sed -n 's/^  id: \(ari:cloud:ecosystem::app\/.*\)$/\1/p' manifest.yml)"
if [[ "$LISTING_APP_ID" == "$JUDGED_APP_ID" ]]; then
  echo "LISTING_APP_ID is the judged app's id. The twin must be a different app." >&2
  exit 1
fi

# Test in the git checkout: some tests read git metadata, which the copy below does not have.
npm test --silent

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
# The local engine build uses the Python sources and graph in the repository root.
(cd "$REPO_ROOT" && git ls-files -z | tar --null -T - -cf -) | tar -xf - -C "$WORK"

cd "$WORK/forge"
npm ci --no-audit --no-fund --legacy-peer-deps >/dev/null
# Run from the checkout using the installed YAML package there, but change only
# the temporary copy. The Python interpreter must have requirements-api.txt installed.
node "$FORGE_SOURCE/marketplace/twin-overlay.mjs" "$PWD" "$LISTING_APP_ID"
node scripts/build-engine.mjs
forge deploy -e production --non-interactive
if [[ -n "${TWG_QUERY_KEY:-}" ]]; then
  forge variables set -e production TWG_QUERY_KEY_LINKED_PAGES "$TWG_QUERY_KEY" >/dev/null
fi
echo "Twin deployed to production. Next: developer console > the twin app > Distribution > Sharing (see forge/marketplace/LISTING.md)."
