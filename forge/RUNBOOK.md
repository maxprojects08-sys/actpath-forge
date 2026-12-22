# ActPath Forge app: deploy runbook

Everything here runs from `forge/` with `FORGE_EMAIL` and `FORGE_API_TOKEN` in the environment.
Never print the token or write it to a file.

## Facts

| Item | Value |
| --- | --- |
| App id | `ari:cloud:ecosystem::app/fd6b7919-80d6-43ce-a303-01f0496311c2` |
| Developer Space | ActPath, `17d568d5-c14b-425c-ba7f-cd4d4c7f9de9` |
| Demo site | https://one-atlas-swun.atlassian.net (Jira, Confluence, JSM, Rovo; expires 2027-03-14) |
| Console | https://developer.atlassian.com/console/myapps/fd6b7919-80d6-43ce-a303-01f0496311c2 |
| Backend | https://actpath-forge-api.vercel.app/api/forge/classify (Vercel project actpath-forge, deployed by hand from `main`, region fra1) |

## Everyday loop (development)

```bash
npm i -g @forge/cli            # not preinstalled in cloud sessions
cd forge && npm ci && npm test
forge deploy -e development --non-interactive
forge install --upgrade -e development -s one-atlas-swun.atlassian.net -p Jira --confirm-scopes --non-interactive
forge install --upgrade -e development -s one-atlas-swun.atlassian.net -p Confluence --confirm-scopes --non-interactive
forge install list             # both rows should say Up-to-date
forge logs -e development      # runtime errors from resolvers and actions
```

`scripts/deploy.sh` wraps the same steps (`FORGE_SITE=one-atlas-swun.atlassian.net ./scripts/deploy.sh`).

## Known gotchas

- **"Agent not allowed" (MANIFEST_INVALID_RULE).** Forge runs a server-side check on the `rovo:agent`
  prompt. It is not deterministic: the same prompt can pass and then fail. It reacted to the sentence
  "Every verdict ... must come from an ActPath action result". If it fails, retry the deploy once or
  twice; if it keeps failing, reword the most recently edited prompt sentence. `--no-verify` skips the
  local lint but not this server check.
- **Imports need extensions.** `forge/package.json` is `"type": "module"`, so the bundler wants
  `./RiskBadge.jsx`, not `./RiskBadge`. `test/import-extensions.test.js` guards this.
- **New scopes = major version.** Adding scopes makes a new major version; installs stay on the old one
  until `forge install --upgrade` (above) runs with `--confirm-scopes`.
- **Two products, two installs.** Jira and Confluence are separate installations; upgrade both.

## Going to production (for the judges' install link)

1. Make sure the backend answers:
   `curl -X POST https://actpath-forge-api.vercel.app/api/forge/classify -H 'content-type: application/json' -d '{"description":"CV screening"}'`
   must not return 404.
2. Deploy: `forge deploy -e production --non-interactive` (retry on "Agent not allowed").
3. Install on the demo site for the video:
   `forge install -e production -s one-atlas-swun.atlassian.net -p Jira --confirm-scopes --non-interactive`, then the same with `-p Confluence`.
   Uninstall the development installs first if you want only one copy visible
   (`forge uninstall -e development -s one-atlas-swun.atlassian.net -p Jira`).
4. **The app owner, in the developer console** (needs a browser login): app → Distribution → Distribution controls →
   Edit → choose **Sharing** → fill app details (vendor name, privacy policy URL, whether the app stores
   personal data: it sends issue/page text to the ActPath API, stores nothing beyond the issue property
   and Confluence content property) → Save. Select Jira and Confluence. Copy the **installation link**
   into the Devpost form and the README.
5. Test the link on a second site (any free developer site) as a judge would. Rovo agent needs a site with
   Rovo; say so in the judge instructions and point to the Jira panel and Confluence byline as the path that
   works everywhere.
6. Later fixes: `forge deploy -e production` updates minor versions automatically; a new scope needs
   `forge install --upgrade -e production ...` on each site, and judges' sites keep the old major until their
   admin accepts the update.

## Optional: Marketplace listing (bonus prize)

- An app with a license in the manifest or submitted for listing can't use the sharing link, so keep the
  shared (unlicensed) app for the judges and only submit a listing if there's time after Submit is ready.
- Needs a Marketplace partner (vendor) profile, a listing (name, tagline, icon 144x144, highlights, 3+
  screenshots, privacy policy and EULA URLs, support contact), and linking the Forge app in the console.
  A free app avoids pricing and licensing setup. Approval takes days, so the prize asks only for the listing
  link or the review ticket.
- All of this is console work under the owner's account.

Sources: [Distribute your apps](https://developer.atlassian.com/platform/forge/distribute-your-apps/),
[Listing Forge apps](https://developer.atlassian.com/platform/marketplace/listing-forge-apps),
[Provision a demo site](https://developer.atlassian.com/platform/forge/provision-a-demo-development-site/).

## Monitoring

- `node forge/scripts/healthcheck.mjs` checks `/api/health`, one classification, the serving region (`fra1`) and
  latency. `node forge/e2e/check-backend.mjs https://actpath-forge-api.vercel.app` checks the 11 demo cases.
- `.github/workflows/healthcheck.yml` runs both every day at 06:00 and 16:00 UTC (and on demand from the Actions tab).
  A failed run emails the repository owner. `DEPLOYMENT_PAUSED` in its log means that Vercel has paused the team.
- Installed app: `forge install list -e production` shows every site and version; `forge logs -e production --since 1h`
  shows resolver and action errors.

## Capacity for judging

- Measured 14 Dec: 30 simultaneous classifications all returned 200, slowest 6.8 s, average 3.8 s; a warm call takes
  about 0.5 s. Vercel functions allow 30 s (`maxDuration` in `vercel.json`); Forge resolvers stop at 25 s and the app
  retries one cold-start failure within that limit.
- The app caches each classification for 6 hours in Forge storage, so reopening a panel does not call the API again.
- Dozens of judges are well inside the Vercel Hobby and Forge free limits. The figure to watch is "Fluid Active CPU" in the
  Vercel team's Usage tab. Measured 22 Dec: a cold start takes about 2 s of computing, a classification 0.05 s, an X-ray of
  62 work items about 4 s, the static website none. Change the plan before the time runs out, not after: a paused team does
  not start again by itself.
- Load tests and text sets run on a local copy, never on the live service: `ACTPATH_RATE_PER_MINUTE=0 uvicorn api.index:app`.
- One client gets 600 requests a minute and 3,600 an hour from each running instance (`api/guard.py`).

## Submission freeze (from Submit until results are announced)

**Installation link (production, Jira + Confluence; created 14/12, do not regenerate):**

<https://developer.atlassian.com/console/install/fd6b7919-80d6-43ce-a303-01f0496311c2?signature=AYABeGZYHC7dOWICUN%2F7q2OGgIoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBfEpAoqGJfh32BPvvOaFWiwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNvNhzfv64VtuBfoSwIBEIA7LSUAs1QtdQZ4OoucUso2lxI0DP1IJJCCd9WZxUy9fTIP%2BpnE6IHAD37n7bAlbvv9tPArKUC9OHNraMwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFLoLEZk74YGWBMylH1WKN4AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMD0HrSEDayxRrSfdYAgEQgDvza6sBLZRn2l7NZy3vrn%2FDN0pKlsZrax6JnET5tylXSJCq5cqaDySDnkBjT0ZEubIzktbeoGzc4mtjvwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEATYY8GGWRPOclcqfjPAAlbcAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzAHQb7IYoqO4SRDcECARCAO%2FYTqLvHobnJHrmAxCbiEFlJkp0v8LDaX16ebHaz2aT6rnQPdOrH38g3Yn%2BUQnRdK%2BvhOVJhSUJg6vxzAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAd4RRLx%2F4D6CgMic1LWDrj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLpj2aXqn%2ByifyZZuqgNhxHAEvKvhyItpWGue7V9T05jKdf%2Bb7KFXSVIMKyGQnsmGZxW3xi2hITgM6bZiIfdAxs1F4%3D&product=confluence&product=jira>

Use this exact link in Devpost, the README and the judge instructions. Redeploying production keeps it valid;
changing Distribution settings or creating a new app would not.

The installation link belongs to the app's production environment and never changes when you redeploy. Judges who
installed the app get every new production deploy automatically, unless it is a new major version.

Before pressing Submit:

1. Merge everything into `main`, wait for CI (`tests`) to pass, deploy the backend if `main` has backend changes
   (see Vercel backend deploys), then run `node forge/scripts/verify-deploy.mjs --expect-commit=<main sha>`.
2. `forge deploy -e production --non-interactive` from that `main`, then `forge version details -e production` and note
   the version number.
3. Tag the commit: `git tag -a codegeist-2026-submission -m "Forge production <version>" && git push origin codegeist-2026-submission`.
4. Install from the link on a second site in a private window, as a judge would, and run through the judge steps.

During judging, do not:

- add or remove scopes, egress domains or modules (a new major version leaves judges on the old one and asks their
  admin to approve again);
- change Distribution in the developer console, rename the app, or delete the ActPath Developer Space;
- change the `actpath-forge` Vercel project's domains, region or protection (the app only trusts
  `https://actpath-forge-api.vercel.app`);
- deploy the backend from a `main` without passing CI (pushes no longer deploy it, but the next manual deploy will);
- let the demo site expire (`one-atlas-swun` expires 2027-03-14).

If something breaks:

- Backend: in Vercel, project `actpath-forge` → Deployments → pick the last good production deployment → Instant
  Rollback. This changes nothing in Forge and costs no deployment quota. Only deployments marked as rollback
  candidates qualify (`isRollbackCandidate` in the Vercel API): READY production builds. After a rollback, run
  `node forge/scripts/verify-deploy.mjs` (no `--expect-commit`). Note: after a rollback Vercel stops auto-assigning
  the domain to new deployments until you **Promote** one, so the next batched deploy must be promoted by hand.
- Forge app: check out the `codegeist-2026-submission` tag (or the last good commit) and `forge deploy -e production`.
  Same scopes means judges move to it without any prompt.

## Vercel backend deploys (manual, in batches)

The Hobby plan allows 100 deployments a day per team, and the limit was hit on 14/12. So pushes to `main` no longer
deploy the backend: `vercel.json` sets `"git": {"deploymentEnabled": false}` and preview deployments are turned off for
the `actpath-forge` project. Merge freely; the backend changes only when someone deploys on purpose.

Deploy the backend once per batch of backend changes (`api/`, `actpath/`, `data/`, `evaluations/`, `forge/static/`,
`index.html`, `demo/`, `requirements-api.txt`, `vercel.json`), not per commit:

1. Make sure `main` has every change of the batch and CI (`tests`) is green.
2. Vercel dashboard -> `actpath-forge` -> Deployments -> **Create Deployment** from branch `main` (or the Vercel API
   `POST /v13/deployments` with `gitSource` `{type: github, repo: actpath-forge, org: maxprojects08-sys, ref: main}`
   and `target: production`).
3. Run `node forge/scripts/verify-deploy.mjs --expect-commit=<sha>` (health, fra1, commit, 11 demo cases, Rovo live
   evals, production installs). Before deploying, the same script can run against a local
   `uvicorn api.index:app --port 8765` with `http://localhost:8765` (only the region check fails locally).
4. If anything fails, use Instant Rollback to the previous production deployment.
5. After the Forge deploy that follows, run `node forge/scripts/verify-features.mjs` (FORGE_EMAIL and FORGE_API_TOKEN set)
   for the features that wait on both deploys:
   - the full compliance plan (`all_duties`) and law timeline (`deadlines`);
   - the Article 6(3) guide, open and closed;
   - German, Spanish, French and Catalan coverage, and emotion read from workers' voices;
   - a live edit round trip on PLAT-33539 (edit trigger, `aiActFreshness`, `aiActReview`).
6. Run `node forge/scripts/verify-rovo-lane.mjs` (no login, about 2 minutes) for the Rovo agent and MCP lane: the whole
   legal audit, Rovo eval, injection attacks and what-if tests, the no-AI and removed-feature questions (Art. 3(1), 2(1)),
   the Article 6(3) guide, the full plan, trigger quotes, the MCP tool list and OAuth discovery. It prints a pass/fail table.

   Then download the evidence CSV from the register and pass it with `--csv=<file>`. Checks 4a-4d report the
   negation cases of the backend thread without failing the run, unless you pass `--strict-negation`.

Forge-only changes (`forge/src`, `forge/manifest.yml`) need `forge deploy -e production`, not a Vercel deploy.

## Optional app key between Forge and the backend

Off by default: with `ACTPATH_FORGE_KEYS` unset on Vercel, `/api/forge/` answers any caller, as before. To make it answer
only the Forge app (and the repo's own checks), turn it on in this order, so nothing breaks in between:

1. Generate a key: `openssl rand -hex 32`. Never commit it or paste it into chat or a PR.
2. Forge: `forge variables set --encrypt -e production ACTPATH_API_KEY <key>`, then `forge deploy -e production`.
   The app now sends `X-ActPath-Key`; the backend still ignores it.
3. GitHub: add the repository secret `ACTPATH_API_KEY` (the daily healthcheck sends it). For local checks against
   production (verify-deploy, legal audit, live eval), export `ACTPATH_API_KEY` in the shell.
4. Vercel: set `ACTPATH_FORGE_KEYS=<key>` (Production) on project actpath-forge and redeploy in the next batch. From now on a call
   without the key gets 401 "This endpoint only answers the ActPath Forge app". `/api/health` stays open.
5. Check: `node scripts/healthcheck.mjs https://actpath-forge-api.vercel.app` with and without `ACTPATH_API_KEY`.

Rotate: set `ACTPATH_FORGE_KEYS=<old>,<new>`, switch the Forge variable and the GitHub secret to `<new>`, redeploy
Forge, then drop `<old>`. Turn off: clear `ACTPATH_FORGE_KEYS` and redeploy the backend.

Trade-off before turning it on: judges and reviewers can then no longer call the API directly with curl; the app
itself is unaffected. Each step needs no manifest, scope or egress change.
