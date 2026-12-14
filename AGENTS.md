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
