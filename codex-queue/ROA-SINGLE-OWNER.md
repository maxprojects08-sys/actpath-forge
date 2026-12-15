# Runs on Atlassian tasks T40-T46: single-owner mode

**Reserved for account max1** (Max, 15/12 19:54Z): every task T40-T46 has `status: reserved-for-max1`. Other accounts
skip them. max1 claims each one in turn by changing `reserved-for-max1` to `claimed-by-max1` (same push procedure as a
normal claim). max1 first finishes, or parks (`status: free` + `note:`), the task it is on now, then starts T40. Design: `forge/docs/RUNS-ON-ATLASSIAN.md` on branch
`claude/project-thread-kcg6vm` (PR #114). Still one task, one claim, one branch and one PR at a time.

## Order and hand-offs (one account)

| Step | Task | Branch from | Hands to the next |
|---|---|---|---|
| 1 | T40 local engine | `origin/claude/project-thread-kcg6vm` | `localCall`, `build-engine.mjs`, shim, native oracle |
| 2 | T44 parity harness | T40's branch | parity report; shim fixes (on this branch) |
| 3 | T43 cold start | T44's branch | fast graph load, timings |
| 4 | T41 twin overlay + switch | T43's branch | `ENGINE_MODE`, overlay, offline-validated twin manifest |
| 5 | T42 evidence CSV | T41's branch | no dynamic web trigger needed in local mode |
| 6 | T45 docs | T42's branch | |
| 7 | T46 CI job | T45's branch | |

Each PR is stacked on the previous one (base `main`; say "stacked on #N" in the body). After you open a PR, set `pr:` in
your task file, then claim the next task in this order right away: in this mode a task's `depends:` counts as met when
its PR is open (merges are paused by Max). Do not wait for merges.

## If another account is free

Only if Max or Claude changes a task back to `status: free`. (T41 and T42 do not need the engine, so they are the ones
that could be split off.)
T43, T44 and T46 must follow T40.

## Model

Use the strongest model/reasoning setting for **T40, T43 and T44** (engine, exact parity, timing). T41, T42, T45 and
T46 are routine.

## Stop rules

Byte-identical parity is the bar. If T44 finds a difference you cannot explain, stop and write a `blocked` STATUS
entry with the case; do not relax the comparison. Never deploy: the development deploy of the twin is done by Claude.
