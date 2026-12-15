# Observed test passes

Run `make test-all` to print the total and the Python, Forge and Playwright breakdown. The
[Test total workflow](../.github/workflows/test-total.yml) records the dated run in GitHub Actions.

The total includes passes reported by each runner. Slow Python tests run with the fast tests.
Expected failures, skipped tests and optional loopback-only cases are excluded from the pass total.
The loopback suite reports its result separately. Playwright contributes only when Chromium is installed.
