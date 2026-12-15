# Testing ActPath

Run from the repository root. Install the pinned Python dependencies and run `npm ci` in `forge/` first.

| Suite | Command |
| --- | --- |
| Forge unit, resolver, render and manifest checks | `cd forge && npm test && npm run check:ui` |
| Forge evaluations through the local API | Run `ACTPATH_RATE_PER_MINUTE=0 python -m uvicorn api.index:app --host 127.0.0.1 --port 8765` from the root, then `cd forge && ACTPATH_LIVE_URL=http://127.0.0.1:8765 npm test` in another shell. |
| Chromium keyboard and accessibility checks | `cd forge && npx playwright install chromium && npm run preview && npm run test:ui` |
| Python engine and API checks | `ACTPATH_RATE_PER_MINUTE=0 python -m pytest -q` |
| Slow Python evaluation checks | `ACTPATH_RATE_PER_MINUTE=0 python -m pytest -q -m slow` |
| Forge line and branch coverage | `cd forge && node --test --experimental-test-coverage --experimental-test-module-mocks "test/**/*.test.js"` |

The coverage measurements below used the offline Forge suite at `db991669` and the same suite with the
new edge-case tests. In both runs the 66 tests that require the local API were skipped for coverage.

| Source module | Line before | Line after | Branch before | Branch after |
| --- | ---: | ---: | ---: | ---: |
| `src/confluenceSave.js` | 47.22% | 78.89% | 29.41% | 46.58% |
| `src/index.js` | 74.65% | 76.83% | 73.21% | 72.50% |
| `src/dossier/publish.js` | 77.78% | 100.00% | 30.00% | 66.67% |
| `src/sample.js` | 89.17% | 95.83% | 66.04% | 76.27% |
| `src/review.js` | 92.19% | 100.00% | 87.14% | 87.01% |

Executing previously untouched code can expose additional branches to Node's coverage counter. The
line coverage increased in each module, and the reported branch percentage fell slightly in two.
