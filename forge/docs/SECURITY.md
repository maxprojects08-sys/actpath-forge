# ActPath for Jira and Confluence: security

How the Forge app protects the customer's data, and how to report a problem. See [PRIVACY.md](PRIVACY.md) for
what data is read, sent and stored. Current as of 14 December 2026.

## Reporting a vulnerability

Email `{{SECURITY_EMAIL}}` with the steps to reproduce. Please do not open a public issue. We answer within two
working days and fix confirmed issues before disclosing them.

## Design

- **Runs on Forge.** All app code runs in Atlassian's Forge runtime. There is no app server of our own between
  Atlassian and the customer, and no Atlassian credentials ever leave Atlassian.
- **Acts as the user.** Every Jira, Confluence and Teamwork Graph read and write uses `asUser()`, so the app can only
  see and change what the person using it can. The one exception is the Confluence byline title, read `asApp()`
  for the page the viewer has open; it shows only that page's saved risk label.
- **One external host.** The only egress is `https://actpath-forge-api.vercel.app` (declared in `manifest.yml`). The app
  sends the text being classified and the person's answers, nothing else (no names, ids, keys, site URL or tokens).
- **No secrets.** The app holds no API keys. The backend endpoint it calls needs none and calls no third party.
- **The panel cannot be pointed elsewhere.** UI resolvers take the work item key or page id from the Forge
  extension context, not from the browser payload, and keep only the person's answers from the payload
  (`userInputs`). Publishing to Teamwork Graph re-reads and re-classifies the work item on the server; it never
  accepts a result, URL or text from the browser.

## Scopes and why each is needed

| Scope | Used for |
| --- | --- |
| `read:jira-work` | Read the work item's summary and description; JQL search for the register |
| `write:jira-work` | Save a result: issue property, `aiact-*` label, one comment (only on an explicit save) |
| `read:page:confluence`, `write:page:confluence` | Read a page; save its result as a content property |
| `read:label:confluence`, `write:label:confluence` | Add or replace the page's `aiact-*` label |
| `search:confluence` | CQL search for pages with a saved result, for the AI Act register (read-only; this endpoint has no granular scope) |
| `read:graph:issue:jira`, `read:graph:issue-comment:jira`, `read:graph:goal:atlassian`, `read:graph:pull-request:external`, `read:graph:repository:external`, `read:graph:page:confluence` | Teamwork Graph context around one work item (parent, links, comments, goals, pull requests, linked pages). Teamwork Graph returns nothing for an object type whose scope is missing, so each hop needs its own scope |
| `read:object:jira`, `write:object:jira`, `delete:object:jira` | The findings connector: publish and withdraw one finding per work item |
| `storage:app` | Remember the connector's connection ids; cache classification results for 6 hours |

There are no admin, user-management or account scopes, and no `manage:*` scopes.

## Controls in the code

- **Publishing is restricted.** Only a project admin (`ADMINISTER_PROJECTS` checked with Jira `mypermissions`) can
  publish or withdraw a finding, a work item under an issue security level is never published, and a finding never
  contains the work item's description, comments or graph context.
- **Input limits.** Description at most 10,000 characters, title 255, at most 10 Annex III points and 40 answers,
  both in the app (`buildRequest`) and in the backend (Pydantic models with `extra = "forbid"`). Teamwork Graph
  context is capped at 6,000 characters, 6 items per source and 4 seconds per query (one retry on a timeout or 5xx, 8 seconds in total).
- **Strict validation.** Role must be `provider` or `deployer`; risk labels used in JQL and CQL come from a fixed
  list, so search strings cannot be injected. Paths to Atlassian APIs are built with Forge's `route` template,
  which encodes every value.
- **Timeouts and fallbacks.** Backend calls time out after 12 s (one retry of 10 s). A Teamwork Graph failure (401,
  empty, schema error, timeout) never blocks a classification; the app classifies the work item's own text.
- **No content in logs.** The app logs error messages and counts, never work item or page text. Unexpected errors
  are shown to the user as a generic message.
- **Dependencies.** `npm ci` from a lockfile; CI runs `npm test` (unit, render and manifest validation) and the
  backend test suite on every push. All `@forge/*` packages are on their latest release (checked 14 Dec 2026).
  `npm audit --omit=dev` still lists advisories in packages those SDKs pull in (ProseMirror, cheerio, css-what);
  npm's only fix is downgrading the Forge SDKs, so they stay until Atlassian updates them. The app renders UI Kit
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

- The backend endpoint is public and unauthenticated, as it holds no data and needs no key. Request bodies are capped
  at 64 KB and each client address has a per-instance rate limit (240 requests a minute, 429 with `Retry-After`).
- The app is not "Runs on Atlassian" eligible, because it calls an external host.
- Teamwork Graph and Rovo MCP are in Preview at Atlassian; their behaviour may change.
