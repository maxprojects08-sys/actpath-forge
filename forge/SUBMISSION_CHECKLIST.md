# Final submission checklist (Codegeist 2026)

Deadline: **Tuesday 22 December 2026, 12:00 PT** (21:00 CET). The detailed steps are in [RUNBOOK.md](RUNBOOK.md#submission-freeze-from-submit-until-results-are-announced);
this page is the order and the owners.

## What is frozen

| Item | Value |
| --- | --- |
| Git tag | `codegeist-2026-submission`, on the `main` commit that production was deployed from |
| Forge app | `ari:cloud:ecosystem::app/fd6b7919-80d6-43ce-a303-01f0496311c2`, environment `production` (note the version from `forge version details -e production`) |
| Installation link | The one in [RUNBOOK.md](RUNBOOK.md#submission-freeze-from-submit-until-results-are-announced) and [README.md](README.md#install-judges-and-evaluators). Never regenerate it |
| Backend | `https://actpath-forge-api.vercel.app`, Vercel project `actpath-forge`, region fra1; `/api/health` shows the deployed commit |
| Runtimes | Forge `nodejs24.x`; CI on Node 22 and Python 3.11 |
| Permissions | Major version 5 (since 14/12: 4 for the edit-trigger scopes, 5 for the evidence web trigger). Any new scope, egress domain, web trigger or other permission makes a new major that every install must upgrade by hand, so none after 5.x |
| Demo site | `one-atlas-swun.atlassian.net` (expires 14 March 2027, after judging ends on 3 February 2027) |

## Must be true before Submit

- [ ] Every pull request for the submission is merged; CI (`tests`) is green on `main`.
- [ ] The backend runs `main`: `node forge/scripts/verify-deploy.mjs --expect-commit=<main sha>` passes.
- [ ] Production is deployed from that commit and the tag is pushed.
- [ ] `node forge/scripts/judge-dry-run.mjs` passes: one installation link everywhere and it answers, backend health,
      every link in the README files, `forge/docs` and the Marketplace listing.
- [ ] The backend answers with the `deadlines` field (batched deploy of 15/12): `curl -s -X POST <backend>/api/forge/classify` with a
      high-risk description returns `deadlines`; otherwise the law timeline falls back to counting returned duties.
- [ ] The whole-workflow table in the root README matches production: save, decision log, dossier, review, gate,
      edit re-check, register timeline, CSV export, compliance plan.
- [ ] On the demo site, a dossier page exists under "CV ranking" (Confluence page 4063233) and one HIGH-RISK work
      item is reviewed, so the video can show both without waiting.
- [ ] The installation link was tried on a second site in a private window, and the judge steps were followed there.
- [ ] The video is under 5 minutes, public on YouTube, shows the app working end to end, and has no third-party
      music or trademarks without permission.
- [ ] Devpost form: track (Apps for Business Teams), bonus prizes with a write-up for each (Rovo agent, MCP, Teamwork
      Graph, Marketplace with the review ticket link), the installation link, the app ID above, testing instructions
      (Rovo needs a Rovo site; the panels work on any site), what existed before the contest and what was built during it,
      the project start date, the AI tools used, Forge feedback, the survey questions and the eligibility boxes.
- [ ] The Marketplace version has the same features as the judged app. The organisers say that a separate build with
      features the listed app lacks does not qualify for that bonus.

## Who does what

| Step | Who |
| --- | --- |
| Merge PRs, CI green, judge dry run | Maintainers |
| Batched backend deploy and `verify-deploy.mjs` | Maintainers |
| `forge deploy -e production`, tag | Maintainers |
| Developer console actions (Distribution, sharing, Marketplace listing) | App owner (needs a browser login) |
| Record and upload the video | App owner |
| Fill the Devpost form and press Submit | App owner |

## During judging (5 January to 3 February 2027)

No new scopes, egress domains or modules; no Distribution changes; no changes to the Vercel project's domain,
region or protection. Rollback steps are in [RUNBOOK.md](RUNBOOK.md#submission-freeze-from-submit-until-results-are-announced).
