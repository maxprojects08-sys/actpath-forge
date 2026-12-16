# Observed test passes

Run `make test-all` to print the total and the Python, Forge and Playwright breakdown. The
[Test total workflow](../.github/workflows/test-total.yml) records the dated run in GitHub Actions.

The total includes passes reported by each runner. Slow Python tests run with the fast tests.
Expected failures and skipped tests are excluded. The Node tests that need the local API run in a second pass
against a loopback server and count once; without that server they are not counted. The 50 role checks that
`tests/test_matrix_legal.py` and `tests/test_metamorphic_forge.py` share count once. Playwright contributes only
when Chromium is installed.

On 16 Dec 2026, the local recount on main at `b8caf2b` produced
`TOTAL: 3909 passed, 0 failed, 2 skipped (pytest 3439, node 428, live 66, playwright 26)`.
The total counts 50 shared role checks once and excludes 138 expected failures. The Playwright stage
was retried on the same checkout after its preview port became available. GitHub Actions also completed
the full workflow on the same commit. [Test total workflow run](https://github.com/maxprojects08-sys/actpath-forge/actions/runs/49762238428)

The previous count was 3,870 on 15 Dec 2026 at `34a833d`. [Previous Test total workflow run](https://github.com/maxprojects08-sys/actpath-forge/actions/runs/49667128206)

Two slow tests are strict expected failures with the reason in the test: the WebAssembly parity input
`web/public/decision.cypher` is not in this repository, and a rerun of the sealed Commission blind set gives
223/388 intake where the published report says 224/388.
