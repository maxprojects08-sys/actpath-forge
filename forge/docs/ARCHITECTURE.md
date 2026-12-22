# ActPath for Jira and Confluence: architecture and data flow

Unless explicitly marked Marketplace edition, this page describes the judged/demo app.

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
  call the backend and save or publish on request. Edit triggers also re-check previously saved items.
- **Rovo agent and MCP tools.** Ten Forge actions shared by the `rovo:agent` and `rovo:mcp` modules. The agent's
  language model is Atlassian's Rovo. ActPath sends it only the action results, which come from the legal graph.
- **Teamwork Graph.** The app reads context around one work item as the user: parent, links, comments from the
  last 90 days, goals, pull requests, and linked pages through a persisted query owned by the app. With the
  `graph:connector` module it can publish a finding (verdict, duties and articles, never the description) as an
  `atlassian:document` linked to the work item.
- **Storage.** Forge app storage holds a 6-hour cache of the backend's answers, keyed by a hash of the request,
  with the derived title removed. It also holds the connector connection ids. Saved results live in the customer's
  own Jira and Confluence content.

## Remote (outside Atlassian)

- **One egress.** `https://actpath-forge-api.vercel.app` is declared under `permissions.external.fetch.backend` and
  marked `inScopeEUD`. Nothing else is called.
- **What is sent.** The text being checked: work item summary and description, or page title and body, plus up to
  6,000 characters of Teamwork Graph context when the user asks for it. That is capped at 10,000 characters in
  total. The request can include answers, the role, Annex III points and an evaluation date. There are no
  dedicated fields for names, account ids, emails, the site URL or work item keys. Jira mentions are replaced,
  but names and identifiers written in ordinary text can still be sent.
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
- **Teamwork Graph unavailable or not granted.** The check screens the work item's own text and says so.
- **Text that does not describe an AI system, or no text at all.** The check gives guidance instead of a verdict.
- **Non-English text.** The panel shows a notice that facts may be missed. The Rovo agent translates chat
  descriptions into English before calling the classifier.

## Marketplace edition (ActPath EU AI Act)

The diagram above is the judged/demo app, which retains the remote FastAPI classifier in Vercel's Frankfurt
EU region (`fra1`). The next Marketplace twin version moves the classifier into the same Forge execution boundary
as the resolvers. See [RUNS-ON-ATLASSIAN.md](RUNS-ON-ATLASSIAN.md) for the build and verification design.

```text
 Atlassian Forge
 Jira / Confluence UI Kit / Rovo / MCP
          |
          v
   resolver / action / trigger
          |    asUser() product reads and authorised writes
          +--> Jira / Confluence / Teamwork Graph / Forge storage
          |
          +--> localCall --> bundled Pyodide (same Python rules)
                          +--> Relate WASM (read-only legal graph)
          |
          +--> requested CSV bytes --> signed-in user's browser
```

The same Python engine and legal graph are bundled at build time, with pinned and checked dependencies.
The twin overlay selects the local engine, removes external fetch permissions and the evidence web trigger,
and keeps the normal Atlassian calls and storage. Customer text and answers do not leave Atlassian for
classification; no external runtime network call or remote-classifier fallback is required. Evidence export
uses the current user's visible register rows and returns the CSV to that user's browser rather than a
dynamic web trigger. The build downloads no customer data.

The Marketplace edition is **built to qualify for Runs on Atlassian; eligibility is confirmed by `forge eligibility`
after deploy**. The design is for the next twin version; live deployment, eligibility and cold-start
verification remain release gates. The judged/demo app stays on the current Vercel flow and manifest.
