# Evergreen tasks (never run out)

Use these only when ASSIGNMENTS.md rules 1-3 leave you nothing. Do them in order; each can be claimed again and again (write `evergreen E<n>` in your STATUS entry instead of claiming a file). One PR per run, branch `codex/<account>-E<n>-<yyyymmdd-hhmm>`.

- **E1 Legal case batch.** Open `evaluations/coverage.md` (or regenerate with `scripts/coverage_report.py`), pick the Article/Annex area with the fewest cases that no open PR is touching, add 20 honest cases (rules in `codex-queue/T50.md`, section "Honest-test rules"). New file `tests/golden_more_<area>_<n>.json` + test.
- **E2 Claims re-check.** Re-run the T61 audit (`evaluations/CLAIMS.md`) against current `main`; fix numbers that drifted after recent merges.
- **E3 Peer review.** Pick the oldest open PR from another account with no STATUS review yet. Check it out, run its tests, read the diff against its task brief, and write a `review` STATUS entry: what passes, what is wrong, with file:line. Do not push to its branch, do not comment on GitHub, do not merge.
- **E4 Flaky test hunt.** Run `cd forge && npm test` and `pytest -q` three times; any test whose result changes is flaky: fix the cause (timers, ordering, network) in a PR, never skip it.

## When even these give nothing
Write a STATUS entry `proposals` with exactly 3 proposed new tasks (title, why it helps the judging criteria, files it would touch, size S/M). Then stop. Claude turns good ones into queue items.
