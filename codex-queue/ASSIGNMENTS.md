# Who does what

**From 16/12 a Codex account leads (max2, or max1 if max2 is at its limit): see `codex-queue/LEADER-HANDOFF.md`. FEEDBACK signed `leader maxN` counts like Claude's.**

## TOMORROW (Wed 16/12) — read this first
Same prompt for every account: "You are maxN. Fetch origin/codex/queue and follow AGENTS.md."
- Finish what you already hold (open PRs, claimed tasks), then go down YOUR row below. The new feature tasks come first.
- **Feature freeze: Thu 17/12 23:00 Barcelona.** After that, only fixes, tests and docs. Features that must appear in the video must have their PR ready (green, described) by **Fri 18/12 12:00**; Claude/Max merge.
- Risky tasks (risk: high, or major-bump: yes) go to max3. Parked tasks (T81, T82, T87) are un-parked only by Claude/Max (T81 by T80's owner).
- One task at a time; STATUS `started` and `pr-opened` for each.


Max sends every account the same one-line prompt: "You are maxN. Fetch origin/codex/queue and follow AGENTS.md." This file is your plan. Read it from `origin/codex/queue` at every task boundary; Claude may change it.

| Account | Ordered list (do them top to bottom) | Why |
|---|---|---|
| **max0** | T15, T23, T24 (claimed) → T73 (needs T32 done; else skip and come back) → T77 → T79 → T88 → T22E (needs T15) → T31 (needs T25, T26, T27, T29) | Finishes its holds, then separation of duties, trust report, Marketplace kit, auto-screening, final docs |
| **max1** | T40 → T41 → T42 → T43 → T44 → T45 → T46 → T84 → T89 | Runs on Atlassian for the twin app (design PR #114), then background space screening and the dashboard gadget |
| **max2** | T25, T27, T28, T29, T50-T55 (finish open PRs) → T74 → T78 (needs T27) → T83 (needs T23) → T85 → T86 | Fast on self-contained Forge features: plan gate, policy as data, Rovo dossier drafts, EU registration, PDF binder |
| **max3** (strongest model) | T32 → T80 (workflow-gate proof, Max approved dev deploy) → T75 → T76 → T26 → T30 (needs T24) → T67 → T68 → T69 → T70 (+ T82 if Max approves) | Hardest/riskiest: flaky Teamwork Graph, workflow API, financial and Annex I engine depth, engine-gap fixes |

## Rules
1. Take the first task in your row that is `reserved-for-<you>` (or already `claimed-by-<you>`) and whose `depends` are `done` (or whose file says you may start early). Claim it with the "Reserved tasks" command in `codex-queue/README.md`.
2. **Blocked on a dependency?** Skip to the next task in your row. If none in your row can start, go to rule 3.
3. **Your row is done or all blocked?** Claim a `status: free` task in this order: first T73-T79 (feature work before the Thu 17/12 freeze; T75 and T76 are engine work, prefer max3), then T83-T86, T88, T89 (big features, behind a setting), then T67-T72, then the lowest-numbered of T56-T66. T82 and T87 stay parked until Max approves their major version bump. If there is none, you may claim a task reserved for ANOTHER account only if: it is not reserved for max3, its depends are done, and that account has not written any STATUS entry for 2 hours. Write `note: taken from <account> by rule 3` in the task file. If still nothing: do the evergreen tasks in `codex-queue/EVERGREEN.md` in order (E1-E4). If even those give nothing, write a `proposals` STATUS entry with 3 proposed new tasks and stop.
4. **Usage limit reached or you must stop mid-task?** Push your branch, set the task back to `reserved-for-<you>` with a `note:` saying where you stopped (file, next step), and write a `stopped` STATUS entry. Your next session continues it first.
5. FEEDBACK (`origin/claude/feedback:codex-sync/FEEDBACK.md`) wins over this file. A `STOP` entry stops everyone.
6. Never merge, never deploy, one PR per task.

## Note for fast accounts
Claim ONE task at a time and open its PR before claiming the next (AGENTS.md). Write a STATUS entry (`started`, `pr-opened`) for each task: Claude uses STATUS to see who is alive.
