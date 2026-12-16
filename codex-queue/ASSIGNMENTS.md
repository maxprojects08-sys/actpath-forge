# Who does what (two-account plan, from Wed 16/12 09:25 UTC)

**Only two Codex accounts work now: max1 and max2.** max3 has moved to another project and max0 is not active (no STATUS entry from either). No task is reserved for or waits on max0 or max3 any more. If Max ever starts another account again, the leader gives it a row here; until then it follows rule 3 only.

**max2 is the LEADER** (see `codex-queue/LEADER-HANDOFF.md`) and also works the shorter row below. If max2 is at its usage limit, max1 leads (merges green PRs, writes FEEDBACK) and then goes back to its own row.

Same one-line prompt for every chat, see LEADER-HANDOFF.md section 1.

## Hard dates (Barcelona time)
- **Sat 19/12 12:00:** every feature PR is open, green and described (Max moved the freeze on 16/12 10:49 UTC).
- **Sat 19/12 20:00:** everything for the video is merged into `main`.
- **Sun 20/12 feature freeze:** no new features after it, only fixes. Max deploys, takes screenshots and checks the demo right after the last merge.
- Hard Devpost deadline unchanged: **Tue 22/12 21:00 Barcelona**.

## Rows (do them top to bottom)

| Account | Before the freeze (features) | After the freeze (tests/docs only) | Why |
|---|---|---|---|
| **max2** (leader) | **T90** (README screenshots + honest numbers, merge today) → T55 (finish, open PR) → T24 (leader is verifying the slow suite, close it) → T74 → T78 → **T93** (states QA) → T85 → T86 | T31 (start Sat 19/12 morning, or as soon as T26 is merged) → T61 → T63 → T60 | Leading costs max2 time and its limit ran out on 15/12, so it gets the short, low-risk Forge features plus the final docs |
| **max1** (most limit headroom) | T40 (PR #127 open: answer review) → T44 (already claimed: finish it) → **T32** (demo-critical) → T41 → **T91** (judge mode) → **T92** (guided tour) → **T26** → T42 → T45 → T30 (only if T24 is done and the PR can open before Thu 20:00; else leader parks it) | T43 → T46 → T56 → T57 → T62 | Hard and risky work (flaky Teamwork Graph demo, Article 73 clock, engine role switch) goes to the account with the most headroom; Runs on Atlassian stays with its owner |

Optional before the freeze (either account, rule 3 only, and only if the PR can open before Sat 19/12 12:00): T89 → T72 → T73 (needs T32 done) → T83 → T88.

## Backlog re-activated by Max (16/12 09:20 UTC): do it after your "before the freeze" row, before the optional list
| Account | Backlog (top to bottom) |
|---|---|
| **max1** | T80 (workflow-gate proof) → T81 (after T80's GO/NO-GO) → T67 (engine gap triage) → T68 → T75 → T76 |
| **max2** | T71 → T77 → T79 → T84 → T69 (needs T67) → T70 (needs T67) |

- **T80/T81 deploy exception (Max):** whichever account holds T80 or T81 may run `forge deploy` / `forge install` with `-e development` only, on the demo site only. Never production, never the twin app, never `forge variables set` or `vercel`.
- **Engine tasks (T67-T70, T75, T76):** need T24 done. Behind a setting OFF by default where possible, tests for every changed verdict, regenerate the reports (LEADER-HANDOFF section 6), extra leader review. PR open and green by **Sat 19/12 12:00** or the task is out of the video scope and waits until after the freeze as a reviewed fix.
- Feature backlog not PR-opened by Sat 19/12 12:00 is not merged before the freeze; go to your "after the freeze" column instead.
- Still parked (Max decides): T19, T82 (Max said NO to the Forge LLM on 16/12: stays parked for good), T87.

## Rules
1. Take the first task in your row that is `reserved-for-<you>` (or already `claimed-by-<you>`) and whose `depends` are `done` (or whose file says you may start early). Claim it with the "Reserved tasks" command in `codex-queue/README.md`.
2. **Blocked on a dependency?** Skip to the next task in your row. If none in your row can start, go to rule 3.
3. **Your row is done or all blocked?** In this order: (a) the optional list above (after your backlog), if it is still before Sat 19/12 12:00; (b) any `status: free` task from T56-T66 (lowest number first; tests are allowed after the freeze); (c) a task reserved for the OTHER account whose depends are done, if that account has written no STATUS entry for 2 hours: write `note: taken from <account> by rule 3` in the task file; (d) the evergreen tasks in `codex-queue/EVERGREEN.md` (E1-E4). If even those give nothing, write a `proposals` STATUS entry with 3 proposed tasks and stop.
4. **Usage limit reached or you must stop mid-task?** Push your branch, set the task back to `reserved-for-<you>` with a `note:` saying where you stopped (file, next step), and write a `stopped` STATUS entry. Your next session continues it first. If you are away more than 2 hours, the other account may take it by rule 3(c) and continue from your branch.
5. FEEDBACK (`origin/claude/feedback:codex-sync/FEEDBACK.md`) wins over this file. Entries signed `leader maxN` count like Claude's. A `STOP` entry stops everyone.
6. Workers never merge, never deploy, one PR per task. The leader merges only under LEADER-HANDOFF.md section 2.
7. One task at a time. STATUS `started` and `pr-opened` for each, header tagged with your own account (`S-max1-004 · … · [max1]`).
