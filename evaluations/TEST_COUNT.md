# Observed test passes

Run `make test-all` to print the total and the Python, Forge and Playwright breakdown. The
[Test total workflow](../.github/workflows/test-total.yml) records the dated run in GitHub Actions.

The total includes passes reported by each runner. Slow Python tests run with the fast tests.
Expected failures and skipped tests are excluded. The Node tests that need the local API run in a second pass
against a loopback server and count once; without that server they are not counted. The 50 role checks that
`tests/test_matrix_legal.py` and `tests/test_metamorphic_forge.py` share count once. Playwright contributes only
when Chromium is installed.

On 22 Dec 2026, the Test total workflow on main at `f7761bd` produced
`TOTAL: 7015 passed, 0 failed, 44 skipped (pytest 5529, node 1254, live 108, playwright 174)`.
The total counts 50 shared role checks once and leaves out 122 expected failures.
[Test total workflow run](https://github.com/maxprojects08-sys/actpath-forge/actions/runs/51084580531)

The previous count was 3,950 on 16 Dec 2026 at `8298922`. [Previous Test total workflow run](https://github.com/maxprojects08-sys/actpath-forge/actions/runs/49823357367)

Two slow tests are strict expected failures with the reason in the test: the WebAssembly parity input
`web/public/decision.cypher` is not in this repository, and a rerun of the sealed Commission blind set gives
223/388 intake where the published report says 224/388.
