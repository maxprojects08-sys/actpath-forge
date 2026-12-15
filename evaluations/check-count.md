# Automated checks

**2,213 checks and evaluation cases** as of 2026-12-15 at Git commit `d9653aecc19aa0c8fb534f6fa1163196e244d25d`.

| Suite | Count | Added | Source |
| --- | ---: | ---: | --- |
| Forge tests passed offline | 330 | 330 | `forge/test/` |
| Python tests collected | 1137 | 1137 | `tests/` |
| Legal audit | 89 | 0 | `forge/eval/legal-audit.json` (Collected as Python tests) |
| Attacks | 25 | 0 | `forge/eval/attacks.json` (Collected as Python tests and exercised across Forge surfaces) |
| Rovo conversations | 38 | 38 | `forge/eval/conversations.json` (Live cases excluded from the offline Forge pass count) |
| Blind Commission examples | 388 | 388 | `evaluations/commission_blind_all.json` (Case catalog, separate from report-consistency tests) |
| Sealed blind intake | 120 | 120 | `tests/intake_blind_120.json` (First-pass case catalog) |
| Sealed holdout intake | 200 | 200 | `tests/intake_holdout2_200.json` (First-pass case catalog) |

The headline combines Forge passes, Python collection and distinct evaluation cases. The Python count follows
the default pytest marker filter. Collection does not attest that tests passed. Forge skipped 66 tests.

Commands used

- `npm test -- --test-reporter=spec (forge/, offline)`
- `python -m pytest --collect-only -q`

Reproduce with `node forge/scripts/count-checks.mjs`. Add `--run` to execute Python tests and report expected failures.
