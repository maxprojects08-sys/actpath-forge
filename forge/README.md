# ActPath for Jira and Confluence

EU AI Act screening where AI features are planned. ActPath reads a Jira work item or a Confluence page that
describes an AI system and returns its risk level, the duties for your role, the dates they apply and the exact
article, each linked to EUR-Lex. When a decisive fact is missing it asks one question instead of guessing.

**[Try it in your browser, nothing to install](https://actpath-forge-api.vercel.app/)**: the app's own Jira panel with the live
service.

ActPath is legal information, not legal advice.

Built for Atlassian Codegeist 2026 (Apps for Business Teams).

## What is in this app

| Module | Key | What it does |
| --- | --- | --- |
| `jira:issuePanel` | `actpath-issue-panel` | "EU AI Act check": checks the open work item when the panel opens; "Route through the AI Act", "Find a version you can ship" and "What the Teamwork Graph changed" ("What its linked work changed" when the epic came from Jira) with the verdict, "Save to work item", "Plan the duties as sub-tasks" and "Ask Rovo" as buttons, then the tabs "To do", "Why", "Review" (human review, decision log, serious incidents) and "Linked work" (Teamwork Graph) |
| `jira:entityProperty` | `actpath-issue-property` | Saved results searchable with JQL: `aiActRisk`, `aiActRole`, `aiActNextDeadline`, `aiActAnnexIii`, `aiActFreshness`, `aiActReview` |
| `confluence:contentBylineItem` | `actpath-page-byline` | "EU AI Act check" on any page; after saving, the byline shows the risk level. The tab "Documents" has "Create system dossier" (Annex IV draft as a child page), "Create FRIA draft" (Article 27) and, for a system that has to be registered, "Create EU database registration draft" (Article 49) |
| `jira:globalPage`, `confluence:globalPage` | `actpath-register`, `actpath-register-wiki` | "AI Act register": every classified work item or page with key figures that filter the list, law timeline with an "as of" day, "X-ray my backlog" (Jira), work not checked yet, "Beat the law" quiz, "Start here" with sample work items, evidence CSV export |
| `jira:workflowValidator` | `actpath-ai-act-gate` | Blocks a transition for HIGH-RISK and PROHIBITED work items until an independent, current review exists. HIGH-RISK also needs a compliance plan with its near-term duties done or waived ([docs/REVIEW_GATE.md](docs/REVIEW_GATE.md)) |
| `jira:adminPage` | `actpath-settings` | Turns the gate and the independent-reviewer rule on or off, sets the review and plan requirements per risk level (one or two reviewers), and can switch off the PDF audit binder. A setup check tests the site each time the page opens |
| `confluence:globalSettings` | `actpath-settings-wiki` | "ActPath settings" for Confluence: can switch off the EU database registration drafts. Forge storage is not shared between Jira and Confluence, so each product has its own settings |
| `trigger` | `actpath-issue-edited`, `actpath-page-edited` | Marks a saved result "Edited since" when its text changes, and re-checks it |
| `confluence:contentProperty` | `actpath-page-property` | Saved page results searchable with CQL: `actpathRisk`, `actpathRole`, `actpathNextDeadline`, `actpathFreshness` |
| `rovo:agent` | `actpath-agent` | "ActPath EU AI Act" agent, prompt in `prompts/agent.md` |
| `action` (x10) | see below | Shared by the agent and MCP |
| `rovo:mcp` | `actpath-mcp` | The same 10 declared actions as MCP tools; skill in `skills/ai-act-screening/SKILL.md` |
| `rovo:skill` | `ai-act-screening` | The same rules for Rovo and for MCP clients |
| `webtrigger` | `actpath-evidence-download` | Serves the evidence file a person has just exported, behind a random token that expires after 10 minutes |
| `graph:connector` | `actpath-findings` | Publishes findings to Teamwork Graph as `atlassian:document` |

Actions: `classify-ai-system`, `classify-jira-issue`, `classify-confluence-page`,
`classify-jira-issue-with-context`, `compare-what-if`, `export-obligations-checklist`, `save-classification-to-issue`,
`create-compliance-plan`, `list-classified-issues`, `publish-finding-to-graph`.

## Codegeist 2026 prize requirements

| Prize | Requirement (Codegeist 2026 rules) | Where this app meets it |
| --- | --- | --- |
| Apps for Business Teams | A Forge app with a manifest and at least one Forge module, built in the submission period, that installs from the install link | `manifest.yml`: Jira, Confluence, Rovo and Teamwork Graph modules; `forge install` from the install link |
| Best Rovo Agent | Uses the `rovo:agent` or `rovo:agentConnector` module, or reusable `rovo:skill` and `rovo:action` modules | `rovo:agent` `actpath-agent` with 10 declared actions, prompt `prompts/agent.md`, 60-conversation eval in `eval/conversations.json` |
| Best App with Atlassian MCP | Exposes tools through the Atlassian MCP server with the `rovo:mcp` module | `rovo:mcp` `actpath-mcp` with the same 10 declared tools; `scripts/mcp-demo.mjs` calls them from an MCP client |
| Best Teamwork Graph Integration | Connects data into the Teamwork Graph and/or consumes data from the Teamwork Graph API | Both: the panel and `classify-jira-issue-with-context` read epics, linked work items, comments, goals, pull requests and the titles of linked pages; `graph:connector` `actpath-findings` publishes findings as `atlassian:document` ([TEAMWORK_GRAPH.md](TEAMWORK_GRAPH.md)) |
| Best Marketplace Published App | Published on the Marketplace or submitted for listing, with the listing or review ticket link | Submitted for approval as "ActPath: EU AI Act screening": [listing](https://marketplace.atlassian.com/apps/2862370031), review ticket [ECOHELP-198118](http://go.atlassian.com/marketplace-support/ECOHELP-198118). The listing uses a second app id, so this app keeps its install link ([which app is listed](marketplace/LISTING.md#which-app-is-listed)) |

## How it works

```
Jira panel · Confluence byline · Rovo agent · rovo:mcp (external MCP clients)
                    │
          Forge actions and resolvers (Node.js)
          │                   │                         │
 Teamwork Graph         Jira / Confluence         HTTPS (declared egress)
 read context,          property, label,                │
 publish findings       comment                  POST /api/forge/classify
                                                  ActPath engine (FastAPI, Vercel)
                                                        │
                                                 data/ai_act.rl legal graph
                                                 (read-only Cypher, paths re-checked)
```

1. The app collects the text of the work item or page. On a work item, the panel and the agent also read Teamwork Graph:
   parent epic, linked work items, comments, goals, pull requests and the titles of linked pages
   (see [TEAMWORK_GRAPH.md](TEAMWORK_GRAPH.md)).
2. It sends the text to `POST /api/forge/classify` on `actpath-forge-api.vercel.app`, the only external host,
   declared under `permissions.external.fetch.backend`.
3. The engine runs read-only Cypher over one legal graph of the AI Act (built from the official EUR-Lex text),
   re-checks the graph path behind every claim and returns a compact result.
4. On request, the app saves the result: a searchable property, a label such as `aiact-high-risk` and a
   comment with the duties and articles. A project admin can also publish the finding to Teamwork Graph, from the panel
   or through the agent.

Teamwork Graph supplies facts about the system, never law. Every legal conclusion comes from the legal graph.

## Data that leaves Atlassian

Only the text being classified is sent to the ActPath backend, which does not store it. On a work item, that text
includes the linked work ActPath read (capped at 6,000 characters). E-mail addresses, web links and @mentions are
replaced first. Names written in the text go with it.

Teamwork Graph is read as the current user. A finding published to Teamwork Graph holds the work item key, the verdict,
the duties with articles and dates, and the provenance, never the work item's summary or description. Only project admins
can publish or withdraw a finding, and work items under an issue security level are never published.

## Install (judges and evaluators)

Open the [installation link](https://developer.atlassian.com/console/install/fd6b7919-80d6-43ce-a303-01f0496311c2?signature=AYABeGZYHC7dOWICUN%2F7q2OGgIoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBfEpAoqGJfh32BPvvOaFWiwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNvNhzfv64VtuBfoSwIBEIA7LSUAs1QtdQZ4OoucUso2lxI0DP1IJJCCd9WZxUy9fTIP%2BpnE6IHAD37n7bAlbvv9tPArKUC9OHNraMwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFLoLEZk74YGWBMylH1WKN4AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMD0HrSEDayxRrSfdYAgEQgDvza6sBLZRn2l7NZy3vrn%2FDN0pKlsZrax6JnET5tylXSJCq5cqaDySDnkBjT0ZEubIzktbeoGzc4mtjvwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEATYY8GGWRPOclcqfjPAAlbcAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzAHQb7IYoqO4SRDcECARCAO%2FYTqLvHobnJHrmAxCbiEFlJkp0v8LDaX16ebHaz2aT6rnQPdOrH38g3Yn%2BUQnRdK%2BvhOVJhSUJg6vxzAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAd4RRLx%2F4D6CgMic1LWDrj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLpj2aXqn%2ByifyZZuqgNhxHAEvKvhyItpWGue7V9T05jKdf%2Bb7KFXSVIMKyGQnsmGZxW3xi2hITgM6bZiIfdAxs1F4%3D&product=confluence&product=jira) as a site admin, pick your site, and install for Jira and Confluence.
Then open any Jira work item (panel "EU AI Act check") or Confluence page (byline "EU AI Act check"). The Rovo
agent "ActPath EU AI Act" needs a site with Rovo.

## Install for development

```bash
npm install -g @forge/cli
forge login
cd forge && npm install
npm test && npm run check:ui
forge deploy
forge install --product jira --site <your-site>.atlassian.net
forge install --product confluence --site <your-site>.atlassian.net
```

The Rovo agent and MCP need a site with Rovo; free developer sites may not have it (`forge site provision`
creates a demo site). Teamwork Graph needs an org admin to grant its scopes and connect the findings connector:
see [TEAMWORK_GRAPH.md](TEAMWORK_GRAPH.md).

External MCP access: Atlassian Administration > Apps > Sites > your site > Connected apps > ActPath > Details, then
under Tools enable "Expose tools to MCP-compatible apps", for the Jira and the Confluence installation. Server URL:
`https://mcp.atlassian.com/forge/<appId>`. `node scripts/mcp-demo.mjs` calls the tools
from the command line. Step-by-step client setup: [docs/MCP.md](docs/MCP.md). What the agent will and won't say:
[docs/AGENT_GUARDRAILS.md](docs/AGENT_GUARDRAILS.md).

## Checks

- `npm test`: unit, handler, render and manifest tests.
- `verify/verify.html`: open it in a browser and drop an evidence CSV to re-check every decision log offline (same
  checks as `scripts/verify-evidence.mjs`).
- `e2e/`: end-to-end checks on an installed site. `node e2e/check-backend.mjs` runs the 11 demo texts against
  the classify endpoint; `node e2e/check-jira.mjs <issueKey>` checks what "Save to work item" wrote;
  [e2e/E2E.md](e2e/E2E.md) is the manual checklist for the panels, the agent, Teamwork Graph and MCP.

## Limits

- Screens against the AI Act as consolidated on 27 July 2026, including the 2026 Digital Omnibus date changes.
  It does not cover national implementing law.
- It checks no other law. When a text plainly describes a crime, such as hacking or secretly watching people, it says "No green
  light" and gives the reason.
- The result depends on the text; when a decisive fact is missing, ActPath asks.
- Teamwork Graph and Rovo MCP are in Preview. If Teamwork Graph does not return the epic, the linked work or the
  comments, ActPath reads them from Jira and says so.

## The engine

The engine (`actpath/`), the classify API (`api/`) and the legal graph (`data/`) live in the repository root;
`tests/` holds their tests. The backend health check, `GET /api/health`, reports the graph version, the API
version and the deployed commit and region.
