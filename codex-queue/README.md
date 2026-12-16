# Codex task queue (several accounts)

One file per task: `codex-queue/T<id>.md`. The live copy is on branch **`codex/queue`**; the copy on `main` is only the starting point.
Rules are in the root `AGENTS.md`, section "Several Codex accounts at once". This file has the commands.

## Task file format

```
id: T15
title: Jira samples across all risk categories
status: free              # free | reserved-for-max1 | claimed-by-max2 | done | parked
claimed-at:               # UTC, set when claiming
branch: codex/sample-all-classes   # existing branch to continue, or codex/<account>-T15
pr: 100                   # PR number once opened
depends: none             # T ids that must be done first
brief: FEEDBACK F-012 (T15) and F-019
```

`done` means the PR is merged into `main`. Whoever sees the merge first (Claude or the account) sets it.

## Why claims cannot collide

All claims go through one branch, `codex/queue`, and nobody force-pushes it. Git only accepts a push that builds on the current tip, so if two accounts claim at the same moment, exactly one push is accepted and the other is rejected. The rejected account fetches again, sees the task taken and picks the next free one.

## One-time setup (each account, from the repository root)

```bash
git fetch origin
# If codex/queue does not exist yet, the first account creates it (only one creation can succeed):
git ls-remote --exit-code origin refs/heads/codex/queue >/dev/null \
  || git push origin origin/claude/project-thread-csc140:refs/heads/codex/queue \
  || true   # after this PR is merged, use origin/main instead
git fetch origin codex/queue
git worktree add ../actpath-forge-queue origin/codex/queue 2>/dev/null || true
```

The STATUS worktree (`../actpath-forge-sync`) is set up as in `codex-sync/README.md`.

## Claim a task

```bash
ACCOUNT=max2      # your account
cd ../actpath-forge-queue
git fetch origin codex/queue && git checkout --detach origin/codex/queue
grep -H -E '^(status|depends):' codex-queue/T*.md     # pick the lowest T with status: free and all depends done
T=T15
sed -i "s/^status: free$/status: claimed-by-$ACCOUNT/; s/^claimed-at:.*/claimed-at: $(date -u +%Y-%m-%dT%H:%MZ)/" codex-queue/$T.md
git commit -am "claim: $T by $ACCOUNT" && git push origin HEAD:codex/queue \
  || { echo "push rejected: someone else changed the queue; fetch and pick again"; git checkout -- . ; }
cd -
```

Only after the push is accepted: write a `started` STATUS entry and start work.

## While working and after

- Branch from the latest `origin/main` as `codex/$ACCOUNT-$T`, unless the task file names an existing branch (then check it out and continue it). One PR per task into `main`. Never merge.
- After opening the PR, set `pr:` in the task file the same way (fetch, edit only your own task file, commit, push; retry on rejection).
- When the PR is merged, set `status: done`.
- If you have to give a task up (limit reached, blocked), set it back to `status: free` with a `note:` line, and write a `blocked` or `stopped` STATUS entry.
- A claim with no STATUS entry from its account for 2 hours may be reset to `free` by Max or Claude only.

## Adding tasks

Only Claude or Max add task files (full brief in FEEDBACK, a short summary in the task file). Accounts never invent tasks.

## Reserved tasks

`status: reserved-for-<account>` means only that account may claim it; every other account skips it (the claim command above only matches `status: free`). The reserved account claims it with:
`sed -i "s/^status: reserved-for-$ACCOUNT$/status: claimed-by-$ACCOUNT/; s/^claimed-at:.*/claimed-at: $(date -u +%Y-%m-%dT%H:%MZ)/" codex-queue/$T.md`
Current reservations (16/12, two-account plan): only max1 and max2 work. The order per account is in `codex-queue/ASSIGNMENTS.md`; max3 and max0 have no reservations any more.
