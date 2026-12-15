# Observed test passes

Run `make test-all` to print the total and the Python, Forge and Playwright breakdown. The
[Test total workflow](../.github/workflows/test-total.yml) records the dated run in GitHub Actions.

The total includes passes reported by each runner. Slow Python tests run with the fast tests.
Expected failures and skipped tests are excluded. The Node tests that need the local API run in a second pass
against a loopback server and count once; without that server they are not counted. The 50 role checks that
`tests/test_matrix_legal.py` and `tests/test_metamorphic_forge.py` share count once. Playwright contributes only
when Chromium is installed.

15 Dec 2026, main at 4d90730: `TOTAL: 3734 passed` (pytest 3,294 − 50 shared, Forge 401, live 66, Playwright 23).
Two slow tests are strict expected failures with the reason in the test: the WebAssembly parity input
`web/public/decision.cypher` is not in this repository, and a rerun of the sealed Commission blind set gives
223/388 intake where the published report says 224/388.
