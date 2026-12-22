# ActPath for Jira and Confluence: security

Unless explicitly marked Marketplace edition, this page describes the judged/demo app.

How the Forge app protects the customer's data, and how to report a problem. See [PRIVACY.md](PRIVACY.md) for
what data is read, sent and stored. Current as of 21 December 2026.

## Reporting a vulnerability

Email peulapeulapeula@gmail.com with the steps to reproduce. Please do not open a public issue. We aim to answer within two
working days and fix confirmed issues before disclosing them.

## Design

- **Runs on Forge.** All app code runs in Atlassian's Forge runtime. There is no app server of our own between
  Atlassian and the customer, and no Atlassian credentials ever leave Atlassian.
- **Acts as the user.** Every Jira, Confluence and Teamwork Graph read and write that a person starts uses `asUser()`,
  so the app can only see and change what the person using it can. Three paths run `asApp()`, because no person is present or the viewer may not be able to read the saved result: (1) the Confluence byline title reads the saved label of the page the viewer has open; (2) the edit triggers (`avi:jira:updated:issue`, `avi:confluence:updated:page`, with `ignoreSelf`) act only on a work item or page that already carries a saved ActPath result: they read its new text, re-check it with the backend and update only ActPath's own saved property (stale flag, re-check result, review state), plus a decision-log entry in Forge storage; (3) the Jira workflow validator reads the saved result and review of the work item being transitioned. None of them writes anything else.
- **One external host.** The only egress is `https://actpath-forge-api.vercel.app` (declared in `manifest.yml`). The app
  sends the system text, optional context, answers and evaluation date. It does not forward Atlassian credentials.
  Personal information in ordinary text may be included. See [Privacy](PRIVACY.md).
- **Optional credentials.** When configured, Forge sends `ACTPATH_API_KEY` to the classifier, which checks
  `ACTPATH_FORGE_KEYS`. Without configured backend keys the endpoint requires no shared key. The optional
  export signing key is separate. Neither setting can be inferred for a live deployment from this repository.
- **One web trigger.** `actpath-evidence-download` serves the CSV a person has just exported from the AI Act register. It
  uses a random 192-bit token. CSV links expire after 10 minutes. The same trigger serves the optional audit
  binder download when enabled.
- **The panel cannot be pointed elsewhere.** UI resolvers take the work item key or page id from the Forge
  extension context, not from the browser payload, and keep only the person's answers from the payload
  (`userInputs`). Publishing to Teamwork Graph re-reads and re-classifies the work item on the server; it never
  accepts a result, URL or text from the browser.

## Scopes and why each is needed

| Scope | Used for |
| --- | --- |
| `read:jira-work` | Read the work item's summary and description; JQL search for the register |
| `write:jira-work` | Save a result (issue property, `aiact-*` label, one comment) and record a human review, only when a person asks; create the compliance plan's sub-tasks, a linked serious incident report or the sample work items, and remove those samples, only when a person asks for it; the edit trigger updates ActPath's own property on an item that already has one |
| `read:page:confluence`, `write:page:confluence` | Read a page; save its result as a content property; create or update the Annex IV dossier, the FRIA draft or, when enabled, the EU database registration draft as a child page, only when a person clicks its button |
| `read:confluence-content.summary` | Receive page-edit events (`avi:confluence:updated:page`) so a saved result is re-checked when its page changes |
| `read:label:confluence`, `write:label:confluence` | Add or replace the page's `aiact-*` label |
| `search:confluence` | CQL search for pages with a saved result, for the AI Act register (read-only; this endpoint has no granular scope) |
| `read:graph:issue:jira`, `read:graph:issue-comment:jira`, `read:graph:goal:atlassian`, `read:graph:pull-request:external`, `read:graph:repository:external`, `read:graph:page:confluence` | Teamwork Graph context around one work item (parent, links, comments, goals, pull requests, linked pages). Teamwork Graph returns nothing for an object type whose scope is missing, so each hop needs its own scope |
| `read:object:jira`, `write:object:jira`, `delete:object:jira` | The findings connector: publish and withdraw one finding per work item |
| `storage:app` | Cache classification results for 6 hours, store decision logs, workflow policy and the app's copy of each review, connector connection IDs, and evidence CSVs for 10 minutes |

There are no admin, user-management or account scopes, and no `manage:*` scopes.

## Controls in the code

- **Publishing is restricted.** Only a project admin (`ADMINISTER_PROJECTS` checked with Jira `mypermissions`) can
  publish or withdraw a finding, a work item under an issue security level is never published, and a finding never
  contains the work item's description, comments or graph context.
- **Input limits.** The app and backend cap the description at 10,000 characters and title at 255. The backend
  also limits requests to 10 Annex III points and 40 answers (Pydantic, `extra="forbid"`). Teamwork Graph
  context is capped at 6,000 characters, 6 items per source and 4 seconds per query (one retry on a timeout or 5xx, 8 seconds in total).
- **Strict validation.** Role must be `provider` or `deployer`; risk labels used in JQL and CQL come from a fixed
  list, so search strings cannot be injected. Paths to Atlassian APIs are built with Forge's `route` template,
  which encodes every value.
- **Timeouts and fallbacks.** Backend calls time out after 12 s (one retry of 10 s at most). A Teamwork Graph failure (401,
  empty, schema error, timeout) never blocks a classification; the app classifies the work item's own text.
- **No content in logs.** The app logs error messages and counts, never work item or page text. Unexpected errors
  are shown to the user as a generic message.
- **Dependencies.** `npm ci` from a lockfile; CI runs `npm test` (unit, render and manifest validation) and the
  backend test suite on every push. All `@forge/*` packages are on their latest release (checked 14 Dec 2026).
  `npm audit` finds no known vulnerability (checked 22 Dec 2026). The Forge SDKs pull in older releases of six
  packages (css-what, domutils, glob, minimatch, parse5, prosemirror-view), so `forge/package.json` pins the fixed
  releases under `overrides`; the bundled app is byte for byte the same with and without them. The app renders UI Kit
  components and never passes user HTML to ProseMirror. `pip-audit` finds no known vulnerability in the backend's
  `requirements-api.txt`.

## Checked on 14 Dec 2026

- **Backend error messages do not echo input.** A request with an extra field or a wrong type gets a generic
  message ("Extra inputs are not permitted", "Input should be a valid string") that repeats none of the values sent.
- **Logs hold no content.** The app logs only unexpected exceptions and connector connection counts, never work
  item text, page text, Teamwork Graph context or results.
- **People without permission get a plain refusal.** A Jira or Confluence 401/403 becomes "You do not have
  permission to ...", and a 404 becomes "not found, or you do not have permission to see it". Publishing a finding
  requires the Administer Projects permission and refuses work items under an issue security level (unit tested).
- **Without Rovo or Teamwork Graph the panels still work.** A site without Rovo just does not show the agent. If the
  graph scopes are missing or the graph fails, the check screens the work item's own text and says so (unit tested
  for 401, empty results, schema errors and timeouts).
- **Fresh install.** On a site with no earlier install, the production app read Teamwork Graph context with no
  manual step. The only admin step is connecting the findings connector, which is needed only for publishing.

## Known limits

- By default the backend accepts requests without a key. The default request cap is 64 KiB and the per-instance
  rate limit is 240 requests a minute per client (429 with `Retry-After`). These defaults are configurable.
- The app is not "Runs on Atlassian" eligible, because it calls an external host.
- Teamwork Graph and Rovo MCP are in Preview at Atlassian; their behaviour may change.

## Signed evidence

The register's CSV export includes an Ed25519 signature when the app environment has a signing key. The
signature covers the exact bytes above the final signature line, including the CSV header, rows, byte-order
mark and line endings. An environment without a key marks the export unsigned.

The published ActPath key fingerprint is `d23d7073a6667230`. From the repository root, run
`node forge/scripts/verify-evidence.mjs export.csv` or open [the offline verifier](../verify/verify.html)
and choose the CSV. Use `--key=trusted-public-key.pem` or paste a trusted PEM into the browser verifier to
check an export from another app environment.

A valid signature ties the unchanged file to the holder of the trusted app signing key. The decision logs
are checked separately. Neither check establishes the legal correctness of the verdict.

Maintainers generate the key with `node forge/scripts/make-signing-key.mjs`, set the encrypted Forge variable
from the printed command, and publish the generated public PEM. Copy that PEM into the verifier's
`PUBLISHED_PUBLIC_KEY` constant and update the fingerprint above whenever the key changes.

The verifier accepts the CSV and, when needed, an alternate trusted public PEM file. The Node CLI and HTML
share their checks. Run `node forge/verify/embed.mjs` after changing the shared checks so the HTML stays standalone.

## Marketplace edition (ActPath EU AI Act)

The controls above describe the judged/demo app and its EU (Vercel `fra1`) backend. For the next Marketplace
twin version, the architecture in [RUNS-ON-ATLASSIAN.md](RUNS-ON-ATLASSIAN.md) changes the runtime boundary:

- The Python rule engine and read-only legal graph run inside Forge using bundled Pyodide and Relate WebAssembly.
  Text and answers stay within Atlassian; there is no external fetch. The temporary twin build overlay removes
  `permissions.external` and the evidence web trigger. The judged manifest is not changed.
- Build-time downloads of pinned wheels are checked against SHA-256 digests; the packaged runtime verifies the
  graph, source data and wheel fingerprints. These downloads are not runtime network requests and do not involve
  customer data. A local-engine failure is reported rather than silently falling back to the remote classifier.
- Existing user permissions and server-side validation continue to apply. The planned local evidence path returns
  the exact signed or explicitly unsigned CSV to the requesting user through a Forge resolver and browser download
  or copy fallback. It needs no public URL, download token, web trigger or export-token storage. A saved CSV
  can be checked with the same offline verifier; this does not establish legal correctness.

The Marketplace edition is **built to qualify for Runs on Atlassian; eligibility is confirmed by `forge eligibility`
after deploy**. No badge, successful deployment or live runtime eligibility is claimed here.
