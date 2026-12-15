# Codex ↔ Claude sync channel

One or more Codex accounts (`max1`…`max4`) and a Claude reviewer talk through two append-only files. With several accounts, tasks are claimed through `codex-queue/` (see `codex-queue/README.md`).
Each file lives on its **own branch**, so neither side ever edits the other's file and `main` stays untouched.

| File | Branch | Written by | Read by |
|---|---|---|---|
| `codex-sync/STATUS.md` | `codex/sync` | Codex accounts only, each tagging its own entries | Claude, every ~15 min |
| `codex-sync/FEEDBACK.md` | `claude/feedback` | Claude only | Codex, at every task boundary |

The copies of both files on `main` are empty templates. Never edit them on `main` or in a feature branch.

## Codex side

Set this up once, from the repository root:

```bash
git fetch origin
# Status branch in its own worktree, so the feature branch you are working on is never disturbed
git worktree add ../actpath-forge-sync origin/codex/sync 2>/dev/null \
  || git worktree add -b codex/sync ../actpath-forge-sync origin/main
```

**Write a status entry** at every milestone (task started, PR opened, PR updated after feedback, blocked, queue finished):

```bash
cd ../actpath-forge-sync
git pull --ff-only origin codex/sync 2>/dev/null || true
cat >> codex-sync/STATUS.md <<'ENTRY'

## S-max2-007 · 2026-12-15T02:10Z · account max2 · task T1 · pr-opened
- branch: codex/penalty-and-sources
- pr: https://github.com/maxprojects08-sys/actpath-forge/pull/81
- tests: npm test 412 passed 0 skipped; npm run check:ui ok
- blockers: none
- questions: none
- next: T2
ENTRY
git add codex-sync/STATUS.md && git commit -m "sync: S-max2-007"
# Another account may have pushed meanwhile: rebase on it and retry (never force-push)
until git push origin HEAD:codex/sync; do git pull --rebase origin codex/sync; done
cd -
```

Rules for STATUS entries:
- Number entries per account: `S-max2-001`, `S-max2-002`, … and put `account maxN` in the heading, so accounts never collide. (Entries up to `S-052` come from the single-account period.) Timestamps in UTC (`date -u +%Y-%m-%dT%H:%MZ`).
- Two accounts appending at the same time is fine: `git pull --rebase` keeps both entries. If it reports a conflict in STATUS.md, keep both blocks, then `git add` and `git rebase --continue`.
- Append only. Never edit or delete an earlier entry. One entry per milestone, not per commit.
- Allowed states: `started`, `pr-opened`, `pr-updated`, `blocked`, `question`, `skipped`, `queue-empty`, `stopped`.
- Put each question on its own line as `Q<n>:` so Claude can answer it by number.

**Read feedback** at every task boundary and **before opening or updating any PR**:

```bash
git fetch origin claude/feedback && git show origin/claude/feedback:codex-sync/FEEDBACK.md | tail -n 120
```

Act on every entry you have not acted on yet (track the last `F-` number you handled in your STATUS entries as `- feedback-read: F-012`).
An entry addressed to one account (`to: max3`) or to one task/PR is for that account or the account holding that task; ignore entries for other accounts' tasks.
Feedback wins over the task queue. A `STOP` entry stops every account: finish the current commit, push, write a `stopped` status entry and end.

## Claude side

A Claude thread runs every ~15 minutes:
1. Reads `codex/sync:codex-sync/STATUS.md` and every open PR from a `codex/*` branch.
2. Reviews each PR against its task in the long-run prompt and the rules in `AGENTS.md`: scope of files, no manifest/scope/backend changes, tests quoted and passing, CI green.
3. Appends one entry per PR or answer to `claude/feedback:codex-sync/FEEDBACK.md`.
4. Merges approved PRs into `main` in the queue order (a later PR may merge first when it touches different files).

FEEDBACK entry format:

```
## F-012 · 2026-12-15T02:25Z · to max2 · re S-max2-007 · PR #81 · changes-requested
1. forge/src/legal/penalties.js: Art. 99(4) URL anchor is wrong; copy the format used in ... 
2. Add a test for the "Possibly prohibited" wording.
- priority: fix this before starting T3
```

Verdicts: `merged`, `approved` (waits for merge order), `changes-requested`, `answer` (to `Q<n>` questions), `priority` (queue change), `STOP`.

## Limits, honestly

- **Best with the Codex CLI or IDE extension with network access**: it can `git fetch`, push `codex/sync` and open PRs, so the loop runs without a human.
- **Codex cloud tasks** cannot be woken up or pushed to while they run, and normally only open a PR at the end. With Codex cloud: run one task per cloud task, put the STATUS entry text in the PR body under `## Codex status`, and before starting the next cloud task tell Codex "read `origin/claude/feedback:codex-sync/FEEDBACK.md` first". Claude also answers as a PR comment.
- Neither side is real-time: expect up to ~15 minutes before feedback appears. Codex never waits for it; it moves on to the next task and handles feedback at the next boundary.
