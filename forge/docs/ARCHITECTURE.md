# ActPath for Jira and Confluence: architecture and data flow

This page describes the app in this repository and the version submitted to the Atlassian Marketplace. Both send the
text to the ActPath API in Frankfurt.

One page for reviewers. It covers what runs where, what leaves Atlassian and what is stored. Details are in
[PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md).

```
 Atlassian cloud (customer site)                                    |  ActPath backend (Vercel, Frankfurt fra1)
                                                                    |
 Jira issue panel ─┐                                                |
 Confluence byline ┼─ UI Kit ── invoke ──> Forge functions (Node) ──┼── POST /api/forge/classify ──> FastAPI
 AI Act register ──┘                        │  asUser() reads       |   text + answers               │
 Rovo agent / MCP ── Forge actions ────────>│  Jira, Confluence,    |   (max 10,000 chars)           ▼
                                            │  Teamwork Graph       |                     rule-based matcher +
                                            │                       |                     legal graph (read-only,
                                            ├─ Forge storage:       |                     built from EUR-Lex)
                                            │  6 h answer cache,    |   <── verdict, duties, dates, articles
                                            │  connector ids        |   nothing stored, no LLM, no 3rd party
                                            └─ writes on request:   |
                                               issue property, label, comment, page property,
                                               Teamwork Graph finding (connector)
```

## Forge-hosted (inside Atlassian)

- **Frontends.** UI Kit panels: the Jira issue panel, the Confluence byline item, and the AI Act register pages
  in Jira and Confluence. They only call the app's own resolvers. No external scripts and no external frontend
  calls.
- **Functions.** Node.js 24 Forge functions. They read the work item or page as the current user (`asUser()`),
  call the backend, and save or publish on request. After an edit, a trigger checks an item with a saved result again.
  That trigger, the workflow validator and the Confluence byline title run as the app ([why](SECURITY.md#design)).
- **Rovo agent and MCP tools.** Ten Forge actions shared by the `rovo:agent` and `rovo:mcp` modules. The agent's
  language model is Atlassian's Rovo. ActPath sends it only the action results, which come from the legal graph.
- **Teamwork Graph.** The app reads context around one work item as the user: parent, links, comments from the
  last 90 days, goals, pull requests, and the titles of linked pages through a persisted query owned by the app. With the
  `graph:connector` module it can publish a finding (verdict, duties and articles, never the description) as an
  `atlassian:document` linked to the work item.
- **Storage.** Forge app storage holds a 6-hour cache of the backend's answers, keyed by a hash of the request, with the
  derived title removed. It also holds the decision logs, the app's copy of each review, the settings, exports for 10
  minutes and the connector connection ids ([full list](PRIVACY.md#what-the-app-stores-and-where)). Saved results live in
  the customer's own Jira and Confluence content.

## Remote (outside Atlassian)

- **One egress.** `https://actpath-forge-api.vercel.app` is declared under `permissions.external.fetch.backend` and
  marked `inScopeEUD`. Nothing else is called.
- **What is sent.** The text being checked: the work item's summary and description, or the page's title and body. For a
  Jira work item it can include up to 6,000 characters of linked work, from Teamwork Graph or Jira. The total is capped at
  10,000 characters. The request can also hold the answers, the role, Annex III points and an evaluation date. There are no
  dedicated fields for names, account ids, e-mail addresses, the site URL or work item keys. E-mail addresses, web links
  and @mentions in the text are replaced before it is sent. Names written in the text are sent with it.
- **Where it runs.** A FastAPI function on Vercel, pinned to region `fra1` (Frankfurt, EU), both in `vercel.json`
  and in the response header checked by `forge/scripts/healthcheck.mjs`.
- **What it does.** A rule-based matcher turns the text into facts. The engine then answers from a read-only legal
  graph (2,938 nodes, 5,350 relationships) built from the official EUR-Lex text, and re-checks the graph path
  behind every claim. It calls no language model and no other service.
- **What it keeps.** Nothing. There is no database for requests, and it does not log request bodies. Vercel keeps
  standard request metadata (time, path, status, IP address) in its platform logs.
- **Guards.** Strict request schema (`extra="forbid"`, length caps), a body size cap, rate limiting, and errors
  that name the field without echoing its value.

## Failure behaviour

- **Backend down or slow.** The panel shows a retryable error after 12 s plus one retry of up to 10 s. Nothing is guessed.
- **Teamwork Graph unavailable, not granted or not up to date.** The epic, the linked work and the comments are read
  from Jira instead, and the panel says so. If Jira does not answer either, the check screens the work item's own text.
- **Text that does not describe an AI system, or no text at all.** The check gives guidance instead of a verdict.
- **Non-English text.** The panel asks for an English summary instead of showing a low verdict, and warns that facts may
  be missed. The Rovo agent translates chat descriptions into English before calling the classifier.

## Planned: the engine inside Forge

The app in use today works as described above. This repository also holds a build that runs the same Python rules and the
same legal graph inside a Forge function, with Pyodide and Relate as WebAssembly. No installed version uses it yet. With
it, no text would leave Atlassian, and the manifest would need no external address and no web trigger.

On 16 December 2026 that build gave the same answer as the backend on 6,259 of 6,259 requests
([parity report](../../evaluations/forge_local_parity.md)). The design and the open checks are in
[RUNS-ON-ATLASSIAN.md](RUNS-ON-ATLASSIAN.md).
