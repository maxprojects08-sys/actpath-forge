#!/usr/bin/env bash
# The pass total comes from the test runners. Suites that need a live endpoint are reported separately.
set -uo pipefail

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$root" || exit 1
artifacts=$(mktemp -d)
api_pid=
cleanup() {
  if [[ -n "$api_pid" ]]; then kill "$api_pid" 2>/dev/null || true; fi
  rm -r -- "$artifacts"
}
trap cleanup EXIT

result=0
python_bin=${PYTHON:-python}
export ACTPATH_RATE_PER_MINUTE=0
export ACTPATH_LIVE_URL=
"$python_bin" -m pytest -o addopts= -q | tee "$artifacts/pytest"
if [[ "${PIPESTATUS[0]}" -ne 0 ]]; then result=1; fi

(cd forge && npm test -- --test-reporter=spec) | tee "$artifacts/node"
if [[ "${PIPESTATUS[0]}" -ne 0 ]]; then result=1; fi

port=${ACTPATH_TEST_PORT:-8765}
"$python_bin" -m uvicorn api.index:app --host 127.0.0.1 --port "$port" > "$artifacts/api" 2>&1 &
api_pid=$!
live_url="http://127.0.0.1:$port"
ready=0
for attempt in {1..30}; do
  kill -0 "$api_pid" 2>/dev/null || break
  if curl --silent --fail --noproxy '*' "$live_url/api/health" >/dev/null; then ready=1; break; fi
  sleep 1
done
if [[ "$ready" -eq 1 ]]; then
  (cd forge && ACTPATH_LIVE_URL="$live_url" node --test --experimental-test-module-mocks 'test/rovo/*.live.test.js') |
    tee "$artifacts/live"
  if [[ "${PIPESTATUS[0]}" -ne 0 ]]; then result=1; fi
else
  printf '%s\n' 'Loopback API unavailable. The live-only tests remain excluded from the total.'
fi

if [[ -z "${ACTPATH_CHROMIUM_PATH:-}" ]] && ! (cd forge && node --input-type=module -e 'import { chromium } from "@playwright/test"; import { existsSync } from "node:fs"; process.exitCode = existsSync(chromium.executablePath()) ? 0 : 1'); then
  ACTPATH_CHROMIUM_PATH=$(command -v chromium || true)
fi
export ACTPATH_CHROMIUM_PATH
if [[ -x "${ACTPATH_CHROMIUM_PATH:-}" ]] || (cd forge && node --input-type=module -e 'import { chromium } from "@playwright/test"; import { existsSync } from "node:fs"; process.exitCode = existsSync(chromium.executablePath()) ? 0 : 1'); then
  (cd forge && npm run preview && npm run test:ui) | tee "$artifacts/playwright"
  if [[ "${PIPESTATUS[0]}" -ne 0 ]]; then result=1; fi
else
  printf '%s\n' 'Chromium is unavailable. Playwright did not run.'
fi

node scripts/test-summary.mjs "$artifacts"
if [[ "$?" -ne 0 ]]; then result=1; fi
exit "$result"
