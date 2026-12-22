# Observed test passes

Run `make test-all` to print the total and the Python, Forge and Playwright breakdown. The
[Test total workflow](../.github/workflows/test-total.yml) records the dated run in GitHub Actions.

The total includes passes reported by each runner. Slow Python tests run with the fast tests.
Expected failures and skipped tests are excluded. The Node tests that need the local API run in a second pass
against a loopback server and count once; without that server they are not counted. The 50 role checks that
`tests/test_matrix_legal.py` and `tests/test_metamorphic_forge.py` share count once. Playwright contributes only
when Chromium is installed.

On 16 Dec 2026, the Test total workflow on main at `8298922` produced
`TOTAL: 3950 passed, 0 failed, 5 skipped (pytest 3436, node 470, live 67, playwright 27)`.
The total counts 50 shared role checks once and excludes 138 expected failures.
[Test total workflow run](https://github.com/maxprojects08-sys/actpath-forge/actions/runs/49823357367)

The previous count was 3,909 on 16 Dec 2026 at `b8caf2b`. [Previous Test total workflow run](https://github.com/maxprojects08-sys/actpath-forge/actions/runs/49762238428)

Two slow tests are strict expected failures with the reason in the test: the WebAssembly parity input
`web/public/decision.cypher` is not in this repository, and a rerun of the sealed Commission blind set gives
223/388 intake where the published report says 224/388.
