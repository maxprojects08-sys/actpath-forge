# Who does what (set by Claude, 15/12 20:00 UTC; updated 22:05 UTC)

Max sends every account the same one-line prompt: "You are maxN. Fetch origin/codex/queue and follow AGENTS.md." This file is your plan. Read it from `origin/codex/queue` at every task boundary; Claude may change it.

| Account | Ordered list (do them top to bottom) | Why |
|---|---|---|
| **max0** | T15 (claimed) → T23 (claimed) → T24 (claimed) → T22E (needs T15 done) → T31 (needs T25, T26, T27, T29 done) | Finishes what it already holds, then tests total and the final docs/seed pass |
| **max1** | T40 → T41 → T42 → T43 → T44 → T45 → T46 | Runs on Atlassian for the twin app (design PR #114); follow each file's own `depends` note |
| **max2** | T25 (claimed) → T27 → T28 → T29 | Self-contained Forge UI features |
| **max3** (strongest model) | T32 → T80 (workflow-gate proof, Max approved dev deploy) → T26 → T30 (needs T24 done) → then, if still free, T68 → T69 → T70 (engine fixes) | The hardest ones: flaky Teamwork Graph bug, legal deadlines, engine change in both engines |

## Rules
1. Take the first task in your row that is `reserved-for-<you>` (or already `claimed-by-<you>`) and whose `depends` are `done` (or whose file says you may start early). Claim it with the "Reserved tasks" command in `codex-queue/README.md`.
2. **Blocked on a dependency?** Skip to the next task in your row. If none in your row can start, go to rule 3.
3. **Your row is done or all blocked?** Claim a `status: free` task in this order: first T73-T79 (feature work before the Thu 17/12 freeze; T75 and T76 are engine work, prefer max3), then T83-T86, T88, T89 (big features, behind a setting), then T67-T72, then the lowest-numbered of T56-T66. T82 and T87 stay parked until Max approves their major version bump. If there is none, you may claim a task reserved for ANOTHER account only if: it is not reserved for max3, its depends are done, and that account has not written any STATUS entry for 2 hours. Write `note: taken from <account> by rule 3` in the task file. If still nothing: do the evergreen tasks in `codex-queue/EVERGREEN.md` in order (E1-E4). If even those give nothing, write a `proposals` STATUS entry with 3 proposed new tasks and stop.
4. **Usage limit reached or you must stop mid-task?** Push your branch, set the task back to `reserved-for-<you>` with a `note:` saying where you stopped (file, next step), and write a `stopped` STATUS entry. Your next session continues it first.
5. FEEDBACK (`origin/claude/feedback:codex-sync/FEEDBACK.md`) wins over this file. A `STOP` entry stops everyone.
6. Never merge, never deploy, one PR per task.

## Note for fast accounts
Claim ONE task at a time and open its PR before claiming the next (AGENTS.md). Write a STATUS entry (`started`, `pr-opened`) for each task: Claude uses STATUS to see who is alive.
