# Testing ActPath

Run from the repository root. Install the pinned Python dependencies and run `npm ci` in `forge/` first.

| Suite | Command |
| --- | --- |
| Forge unit, resolver, render and manifest checks | `cd forge && npm test && npm run check:ui` |
| Forge evaluations through the local API | Run `ACTPATH_RATE_PER_MINUTE=0 python -m uvicorn api.index:app --host 127.0.0.1 --port 8765` from the root, then `cd forge && ACTPATH_LIVE_URL=http://127.0.0.1:8765 npm test` in another shell. |
| Chromium keyboard and accessibility checks | `cd forge && npx playwright install chromium && npm run preview && npm run test:ui` |
| The demo page in Chromium | `cd forge && npm run test:demo-page` |
| Python engine and API checks | `ACTPATH_RATE_PER_MINUTE=0 python -m pytest -q` |
| Slow Python evaluation checks | `ACTPATH_RATE_PER_MINUTE=0 python -m pytest -q -m slow` |
| Every suite, with one total | `make test-all` ([observed counts](../../evaluations/TEST_COUNT.md)) |
| Forge line and branch coverage | `cd forge && node --test --experimental-test-coverage --experimental-test-module-mocks "test/**/*.test.js"` |

Without `ACTPATH_LIVE_URL` the tests that need the local API are skipped. The documentation has tests too:
`test/docs-claims.test.js` compares the numbers in these pages with their source files, and `test/docs-links.test.js` checks
every relative link.
