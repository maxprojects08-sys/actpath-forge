# Leader handoff: a Codex chat now leads the Codegeist 2026 work

Written 16/12/2026 ~09:00 UTC by Claude (the previous leader), on Max's request: Claude has little usage left, so one Codex chat leads and the other accounts keep working tasks.
Times are Barcelona time (CET, UTC+1) unless marked UTC.

- **Leader:** `max2` (the most productive account). If max2 is at its usage limit, `max1` leads instead, and gives the lead back when max2 returns only if Max says so.
- **Workers:** max1 only. **Update 16/12 09:25 UTC (Max):** max3 moved to another project and max0 is not active, so exactly two accounts work: max2 (leader + its own short row) and max1 (the rest, including the hard tasks). The plan is `codex-queue/ASSIGNMENTS.md`. Never reserve a task for max0 or max3.
- This file lives on branch `codex/queue` (`codex-queue/LEADER-HANDOFF.md`). The leader re-reads it, plus `AGENTS.md` and `codex-queue/ASSIGNMENTS.md`, at the start of every session.

## 1. Start messages (Max pastes one line into each chat)

| Chat | Message |
|---|---|
| Leader (max2) | `You are max2 and you are the LEADER. Fetch origin/codex/queue, read AGENTS.md, then codex-queue/LEADER-HANDOFF.md, and follow it. Talk to me in Catalan.` |
| Leader fallback (max1) | `You are max1 and you are the LEADER (max2 is at its limit). Fetch origin/codex/queue, read AGENTS.md, then codex-queue/LEADER-HANDOFF.md, and follow it. Talk to me in Catalan.` |
| max1 (when not leading) | `You are max1. Fetch origin/codex/queue and follow AGENTS.md.` |
| max2 (when not leading) | `You are max2. Fetch origin/codex/queue and follow AGENTS.md.` |

## 2. What the leader may do that workers may not

`AGENTS.md` says workers never merge and never write FEEDBACK. The leader is the exception, and only for these:

1. **Merge** a pull request into `main` of `maxprojects08-sys/actpath-forge` when all of this holds: CI checks `forge-api`, `forge-app` and `forge-ui` are green on the PR's head commit; the diff matches its task brief; it does not touch `forge/manifest.yml` scopes, permissions, `external.fetch`, webtriggers or modules (that forces a new major version); it invents no legal fact, date or number. Squash merge (`gh pr merge <n> --squash --delete-branch=false`, or the GitHub web button if `gh` is not signed in; if neither works, list the PRs ready to merge for Max).
2. **Write FEEDBACK** entries on branch `claude/feedback` (`codex-sync/FEEDBACK.md`, append only, next number after the last `F-`, header `## F-0NN · <UTC> · re S-… · PR #… · merged|changes-requested|answer`). Sign them `leader max2`. This is how workers get review comments and orders; a `STOP` entry stops everyone.
3. **Edit the queue** on `codex/queue`: task statuses, `ASSIGNMENTS.md` rows, new task files (T90 and up). Never force-push it.
4. **Reset stale claims**: a claim with no STATUS entry from its account for 2 hours may be set back to `free` or `reserved-for-<other>` with a `note:` line.

The leader never does these (Max only, or Max's explicit yes in the leader chat for that exact step):
- `forge deploy`, `forge install`, `forge variables set`, `forge register`, any `vercel` command or Vercel project change. (Exception, Max 16/12: whichever of max1/max2 holds T80 or T81 may `forge deploy`/`forge install -e development` on the demo site only. Nothing else, never production.)
- Anything in `maxprojects08-sys/actpath` (another contest; never clone, read or push) or `actpath-eu.vercel.app` and Vercel projects `actpath` / `actpath-api`.
- Making the repo public, Devpost, YouTube, the video, the Marketplace console, the Atlassian admin console.
- Un-parking T82 or T87 (they need a major version bump; Max must say yes).

## 3. Leader loop (every ~30-60 minutes of work)

1. `git fetch origin` and read: open PRs (`gh pr list` or the GitHub page), the tail of `origin/codex/sync:codex-sync/STATUS.md`, the tail of `origin/claude/feedback:codex-sync/FEEDBACK.md`, and `grep -H -E '^(status|pr|depends):' codex-queue/T*.md` on `origin/codex/queue`.
2. **Review and merge** green PRs in task order (feature PRs needed for the video first). Check out the branch, run the tests the task touches (`cd forge && npm test && npm run check:ui`; `ACTPATH_RATE_PER_MINUTE=0 pytest -q` for Python), read the diff against the task file's brief. Merge, or write a `changes-requested` FEEDBACK entry `to: maxN` with file:line.
3. After each merge, set that task to `status: done` on `codex/queue`. Check whether it unblocks a `depends:` and say so in FEEDBACK.
4. **Keep both accounts busy, and balanced.** If max1 or max2 has nothing startable in its row, move tasks to it in `ASSIGNMENTS.md`. Hard or risky tasks go to the account with more limit headroom (on 16/12 that is max1; max2 ran out on 15/12 and also spends budget leading). Follow the Backlog table in ASSIGNMENTS.md; after the freeze add only tests/docs tasks (T90+), with a full brief, when fewer than 6 are unclaimed.
5. **Stalled work:** a claim with no STATUS for 2 h is reset (rule above). Tell the account in FEEDBACK.
6. **Honest numbers:** after merges that add tests, recount (section 6) and keep `README.md`, `evaluations/TEST_COUNT.md` and the Devpost numbers in step.
7. Report to Max in Catalan, briefly, only: merges done (one line per batch), blockers, and things only he can do (deploy, video, Submit, decisions).

## 3b. Judge-friendliness first (Max, 16/12)
An outside review says the score rises with less friction and visible proof, not more modules. T90 (README screenshots, honest numbers), T91 (judge mode, no org-admin step), T92 (guided tour) and T93 (states QA) outrank every backlog feature. Review and merge them first. No new scopes for any of them.

## 4. Calendar (hard dates)

| When (Barcelona) | What |
|---|---|
| **Sat 19/12 12:00** | Every feature PR open, green and described. (Max moved the freeze on 16/12 10:49 UTC; the old Thu 17/12 / Fri 18/12 dates are gone.) |
| **Sat 19/12 20:00** | Everything for the video merged into `main`. |
| **Sun 20/12** | Feature freeze: only fixes after this. Right after the last merge, Max deploys to production (Forge app + Vercel backend) from the frozen `main` (`forge/RUNBOOK.md`, "Freeze" and "Deploy"; the leader prepares the exact commit and a checklist), takes screenshots, checks the demo, then records the video. |
| Mon 21/12 | Target: repo public, Devpost Submit (Max). |
| **Tue 22/12 12:00 PT = 21:00 Barcelona** | Hard Devpost deadline. Nothing after this. |
| before 5/1/2027 | A prod deploy must exist before Forge starts refusing manifests without `app.rovo` support (already done; just do not break it). |

## 5. State of the queue on 16/12 ~09:00 UTC (read this before acting)

**Merged into `main` (set to `done` in this handoff commit):** T15 #100, T22E #99, T23 #113, T25 #115, T27 #116, T28 #117, T29 #118, T50 #119, T51 #120, T52 #121, T53 #122, T54 #123. Engine fixes #111 are merged too. `main` head: `5b156ce`.

**Open PRs (all three CI green on 16/12 08:45 UTC):**
- #86 `claude/marketplace-status`: docs saying the Marketplace listing is submitted. Safe docs; merge it.
- #112 `claude/project-thread-csc140`: the queue machinery itself. Merge it, or close it if `codex/queue` is enough; it does not change the app.
- #114 `claude/project-thread-kcg6vm`: Runs on Atlassian design + spike for the twin (max1's T40-T46 build on it). Merge when max1's first T40 PR needs it.

**In progress / stalled:**
- **T55** (max2): branch `codex/max2-T55` pushed, no PR. Last STATUS S-081 at 20:44 UTC 15/12. max2 continues it first.
- **T24** (max0, claimed 19:33 UTC 15/12, no STATUS since): "make #111 pass the slow suites". #111 is merged; the known slow failures are documented and accepted (see section 6). **T24 blocks T30, T65, T68-T71, T75, T76.** First leader action: run `pytest -m slow -q -n 4` on `main` (needs `pip install pytest-xdist`). If only the two accepted failures remain, mark T24 `done` with a note; else give T24 to max1 (after its T32/T26) with the list of failing tests. (16/12: T24 is now reserved-for-max2, the leader.)
- **T40** (max1, claimed 20:28 UTC 15/12): no branch pushed yet. If max1 writes no STATUS by the time you read this + 2 h, reset it to `reserved-for-max1` with a note.
- **max3 and max0: gone (16/12 09:25 UTC).** Their tasks were moved: T32, T26, T30 → max1; T24, T31 → max2; T73, T88 optional. Max re-activated T67-T71, T75-T77, T79-T81, T84 as backlog (ASSIGNMENTS.md "Backlog"). Engine ones need a green PR by Sat 19/12 12:00 and your extra review, or they wait until after the freeze.
- STATUS entries S-070…S-081 are tagged `[max1]` in the header but say `account: max2` in the body: they are max2's. Ask accounts to tag consistently.

**Parked, waiting for Max (do not un-park without his answer):**
- **T82** Forge LLM reads messy descriptions: needs a new major version (new scope). Judges have nothing installed, so a major bump only makes our demo site re-consent; Max still has to say yes. **16/12: Max said NO (no Forge LLM); parked for good.**
- **T87** Team independence via Teamwork Graph teams: same, new TWG scopes = major version. Depends on T73.
- **T80 / T81**: back in max1's backlog (Max, 16/12); dev-deploy exception applies to max1/max2.
- T19: parked for good (docs part merged in #108).

## 6. Honest test counts (Max's rule)

- Never write a number you did not measure. Skipped, xfail and live-skipped tests do not count. One TOTAL line from `make test-all` (`scripts/test-all.sh`) is the source.
- Last measured: **3,870 passing** on `34a833d` (pytest 3,400 − 50 shared role checks, node 428, live 66, Playwright 26; 74 strict xfails excluded). README says so since #126.
- To recount: run the GitHub workflow **"Test total"** (`.github/workflows/test-total.yml`, workflow_dispatch on `main`, ~25 min) and read its TOTAL line; or `make test-all` locally. Then update `README.md`, `evaluations/TEST_COUNT.md` and run `cd forge && npm run build:measured` in one docs PR.
- CI runs only the fast pytest; slow tests can rot. Known accepted slow failures (not counted): `test_parity_wasm_full` (web/public/decision.cypher not in this repo) and `test_commission_blind_all` (sealed report 224/388, rerun 223/388; README notes 223, #125).
- After any engine change, regenerate: `python -m scripts.metamorphic_variants --write`, `scripts.metamorphic_eval`, `scripts.exhaustive_parity`, `scripts.run_commission_extra`, official examples, and `npm run build:measured` (README hash).

## 7. Rules that do not change

- No fake claims: no invented legal facts, dates, numbers, users, reviews or screenshots. Legal dates from EUR-Lex. Every number in docs comes from a file in the repo.
- All code, docs and submission text in English. Talk to Max in Catalan.
- No new Forge scopes, egress, webtriggers or modules on the judged app (each = major version). Feature work that needs one goes behind a setting that is OFF by default, or waits for Max.
- The judged app id `fd6b7919-…` and its install link must keep working. The Marketplace twin (`com.actpath.euaiact`, listing 2862370031, ticket ECOHELP-198118) is "submitted for approval", never "approved".
- Stability beats features: after the freeze, a risky PR waits even if it is green.
- Max only wants to hear about things he must do himself. Do not ask him permission for queue or review work.

## 8. What only Max can do (remind him on these dates)

| Step | When |
|---|---|
| Keep max1 and max2 running (restart a chat with its one-line prompt when its limit resets) | always |
| Answer the T87 major-version question (T82: Max said NO on 16/12, stays parked) | before Sat 19/12 12:00 |
| Production deploy right after the last merge (Sat 19/12 evening or Sun 20/12): Forge (`forge deploy -e production`, needs `forge login` with his Atlassian API token) and backend (Vercel, team skyrank1, project actpath-forge, manual deploy, `git.deploymentEnabled` is false) | Sat 19/12, from the frozen `main` (`forge/RUNBOOK.md`) |
| Record the video (<5 min, English, YouTube public) with `video/recording-route.md` and `forge/demo/DEMO_KIT.md` | after the deploy |
| Make the repo public, fill in Devpost, Submit (`MAX-KIT.md` in the project files) | Mon 21/12 (hard limit Tue 22/12 21:00) |

## 9. Limits of a Codex leader (what it cannot replace)

- It cannot deploy unless Max signs in (`forge login`, `vercel login`) on the machine and says yes for that deploy.
- It cannot see the Atlassian demo site as a user, so it cannot take screenshots or click through Jira/Confluence; Max checks the live app.
- It cannot record or edit the video, or submit on Devpost.
- It cannot see Claude's project threads or the Claude Docs (plan, submission materials doc). The submission materials doc's status table is no longer updated by Claude: keep the repo `README.md` the source of truth and tell Max which numbers changed before he copies the Devpost text.
- It cannot merge if neither `gh` nor the GitHub web session is signed in as Max; then it lists ready PRs for Max to click.
