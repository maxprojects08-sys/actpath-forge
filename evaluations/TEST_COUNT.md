# Observed test passes

Run `make test-all` to print the total and the Python, Forge and Playwright breakdown. The
[Test total workflow](../.github/workflows/test-total.yml) records the dated run in GitHub Actions.

The total includes passes reported by each runner. Slow Python tests run with the fast tests.
Expected failures and skipped tests are excluded. The Node tests that need the local API run in a second pass
against a loopback server and count once; without that server they are not counted. The 50 role checks that
`tests/test_matrix_legal.py` and `tests/test_metamorphic_forge.py` share count once. Playwright contributes only
when Chromium is installed.

15 Dec 2026, main at 34a833d ([Test total run](https://github.com/maxprojects08-sys/actpath-forge/actions/runs/49667128206)):
`TOTAL: 3870 passed, 0 failed, 5 skipped` (pytest 3,400 − 50 shared, Forge 428, live 66, Playwright 26);
74 strict expected failures excluded. Earlier the same day, at 4d90730: 3,734.
Two slow tests are strict expected failures with the reason in the test: the WebAssembly parity input
`web/public/decision.cypher` is not in this repository, and a rerun of the sealed Commission blind set gives
223/388 intake where the published report says 224/388.
