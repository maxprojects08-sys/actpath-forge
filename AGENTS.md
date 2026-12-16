# ActPath Project Instructions

## Language
- Write all source code, comments, documentation, interface copy, and submission materials in English.
- Communicate project status to the user in Catalan.

## Workflow
- Work on your own branch, created from the latest `main`, and open one pull request into `main`. Never push to `main`, never merge, never force-push or rewrite history. A maintainer merges.
- Keep each change focused. Use small, descriptive commits.
- Run the relevant tests before opening or updating a pull request (`cd forge && npm test && npm run check:ui`; `pytest -q` with `ACTPATH_RATE_PER_MINUTE=0` for Python changes). Do not open a pull request with failing, skipped or deleted tests.
- Prefer a working end-to-end product over optional features.

## Codex and other automated agents
This app is a live Codegeist 2026 entry. Stability beats features. These rules override any brief or older instruction:
- Branch name `codex/<topic>` (Claude threads use `claude/<topic>`). One pull request per task, into `main` of `maxprojects08-sys/actpath-forge`.
- Never touch, clone or push to `maxprojects08-sys/actpath`. Never call or change `actpath-eu.vercel.app` or any Vercel project.
- Never deploy: no `forge deploy`, `forge install`, `forge register`, `forge variables set` or `vercel`. Deploys are done by the maintainers after merging.
- Do not add or change Forge permissions/scopes, `external.fetch` addresses, webtriggers or modules in `forge/manifest.yml`: each forces a new major version of the live app. Leave `manifest.yml` alone unless your task says otherwise.
- Do not change the backend (`api/`, `actpath/`, `vercel.json`, `requirements*.txt`) unless your task says so. If you think a change outside your task's files is needed, describe it in the pull request instead.
- Never invent legal facts, dates or numbers (test counts, accuracy). Compute them from files in the repo or official sources (EUR-Lex) and say where each comes from.
- `forge/package.json` is `"type": "module"`: relative frontend imports need explicit `.js`/`.jsx` extensions.

## Legal accuracy
- Treat the EU AI Act as legal information, not legal advice.
- Attach an exact `source` citation to every legal graph node.
- Verify legal dates against official sources. Mark uncertain nodes with `needs_review: true`; do not guess.

## Privacy and secrets
- Never commit `.env`, API keys, tokens, personal audit records, or generated audit databases.
- Keep legal graph data separate from user audit records.
- LLM use must remain optional; the application must work without API credentials.

## Several Codex accounts at once (max1 and max2 since 16/12)
From 16/12 only two Codex accounts work: **max1** and **max2** (max2 is also the leader). max0 and max3 are not active; no task waits on them. Each chat is told its name in its first prompt. Procedure and commands: `codex-queue/README.md`.
- The task queue is `codex-queue/T<id>.md`, one file per task, and lives on branch `codex/queue`. That branch is the only place where task status changes. Read it there (`git show origin/codex/queue:codex-queue/...`), not on `main`.
- Before anything else, and at every task boundary, read `origin/claude/feedback:codex-sync/FEEDBACK.md`. Feedback wins over the queue. A `STOP` entry stops every account.
- **Your task list is in `codex-queue/ASSIGNMENTS.md` on `origin/codex/queue`** (one row per account: max1 and max2). Follow its rules: your row first, then free tasks, then (rule 3) the optional list, free tests, and stale tasks of the other account. Claim one task at a time by pushing the status change to `codex/queue`. The claim counts only if your push is accepted.
- The only prompt Max sends is "You are maxN. Fetch origin/codex/queue and follow AGENTS.md." Read this file and `codex-queue/ASSIGNMENTS.md` from that branch (`git fetch origin codex/queue && git show origin/codex/queue:AGENTS.md`).
- Never edit, work on or push to a task claimed by another account. Never force-push `codex/queue`, `codex/sync` or anyone's branch.
- Work branch: `codex/<account>-T<id>` from the latest `origin/main`, unless the task file names an existing branch/PR to continue. One pull request per task. Do not merge.
- Write STATUS entries on `codex/sync` tagged with your account (`S-max2-004 · … · account max2 · task T15 · pr-opened`).
- Never sit idle: after your row and the free tasks (T50+ backlog), do the evergreen tasks in `codex-queue/EVERGREEN.md` (E1-E4) in order. Only if those give nothing, write a `proposals` STATUS entry with 3 proposed tasks (title, why, files, size) and stop. Do not put invented tasks in the queue yourself; Claude does.

## Leader (from 16/12)
Dates (Barcelona, Max 16/12): feature PRs open and green by Sat 19/12 12:00, all merged by Sat 19/12 20:00, feature freeze Sun 20/12 (fixes only after), hard Devpost deadline Tue 22/12 21:00.
One Codex account is the leader (normally max2; max1 if max2 is at its limit). Its rules and extra rights (merge green PRs, write FEEDBACK, edit the queue, reset stale claims) are in `codex-queue/LEADER-HANDOFF.md` on `origin/codex/queue`. Every other account follows the leader's FEEDBACK entries (signed `leader maxN`) exactly as it followed Claude's. The rules above still apply to every account, the leader included, except where that file says otherwise.
