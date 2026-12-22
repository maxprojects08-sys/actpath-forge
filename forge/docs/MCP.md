# Using ActPath from an external MCP client

ActPath exposes its ten actions as MCP tools through the `rovo:mcp` module `actpath-mcp`. Atlassian hosts the
server, so any MCP client that speaks Streamable HTTP and OAuth 2.1 can use it: Claude Code, Claude Desktop,
MCP Inspector, Cursor or your own agent. Every tool returns the same JSON as the Rovo agent's actions, with
EUR-Lex links on every duty and the line "Legal information, not legal advice".

## Endpoint

```
https://mcp.atlassian.com/forge/fd6b7919-80d6-43ce-a303-01f0496311c2
```

`node scripts/mcp-demo.mjs --print-config` prints it from the manifest for any other app id.

## Connect

1. **An admin turns the tools on.** In Atlassian Administration, open Apps > Sites > your site > Connected apps >
   ActPath > Details. Under Tools find "Expose tools to MCP-compatible apps" and select **Enable tools**. ActPath is
   installed once in Jira and once in Confluence, and
   [the switch is set per installation](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/):
   turn it on for both.
2. **Add the server to your client.**
   - Claude Code: `claude mcp add --transport http actpath https://mcp.atlassian.com/forge/fd6b7919-80d6-43ce-a303-01f0496311c2`, then run `/mcp` and sign in.
   - Any client that reads `.mcp.json`:
     ```json
     { "mcpServers": { "actpath": { "type": "http", "url": "https://mcp.atlassian.com/forge/fd6b7919-80d6-43ce-a303-01f0496311c2" } } }
     ```
   - MCP Inspector: `npx @modelcontextprotocol/inspector`, Transport "Streamable HTTP", the URL above.
3. **Sign in.** The client opens an Atlassian consent page. Choose the site, then approve the scopes and the tools.
   The client registers itself (dynamic client registration) and uses PKCE, so there is no client secret to copy.

### If a call is refused

`rovo:mcp` is a Preview feature. Two known issues affect apps that, like ActPath, work in both Jira and Confluence:

- **"not allowed to expose its tools over the external MCP endpoint on this site"**, although the admin page shows
  **Enabled** ([community thread 103670](https://community.developer.atlassian.com/t/103670)). First check that the tools
  are enabled for both installations, Jira and Confluence. If they are, the workaround reported there is to uninstall the
  app from Confluence, select **Disable tools** and then **Enable tools**, and install it in Confluence again. One user reports that the error came back after a few minutes.
- **"MCP_UNAUTHENTICATED: User consent required"** on every call
  ([community thread 104088](https://community.developer.atlassian.com/t/104088)). Ask the **ActPath EU AI Act** Rovo agent
  the same question once and approve the access prompt. The agent uses the same actions, so the consent then covers the
  MCP tools too.

### Which installation answers

Atlassian can run a call, from the Rovo agent or an MCP client, in the Jira or in the Confluence installation. The
verdict, the duties and the plan are the same. The confirmed reviews, the decision log and the findings connector are kept
in Jira's app storage, which [Confluence cannot read](https://developer.atlassian.com/platform/forge/storage-reference/kvs/),
so a call that runs in Confluence says so: `list-classified-issues` gives a reviewed item the state `unknown` with a
`reviewNote`, `save-classification-to-issue` adds a `note` about the log, and `publish-finding-to-graph` answers
`publish_from_jira`.

## Tools

| Tool | What it does |
|---|---|
| `classify-ai-system` | Classifies a system described in plain language: verdict, duties for the role, dates, EUR-Lex articles. May return `needs_input` with one question. |
| `classify-jira-issue` | The same, for a Jira work item (`issueKey`). |
| `classify-confluence-page` | The same, for a Confluence page (`pageId`). |
| `classify-jira-issue-with-context` | Classifies a work item with Teamwork Graph context (epic, linked work items, comments, goals, pull requests, titles of linked pages). |
| `compare-what-if` | Re-runs a check with one fact changed (role, human final decision, profiling...) and lists duties added and removed. |
| `export-obligations-checklist` | Markdown checklist of duties grouped by date, ready to paste into Confluence, Jira or a PR. |
| `save-classification-to-issue` | Writes the result to the work item: label, issue property (JQL `aiActRisk`), comment. |
| `create-compliance-plan` | Previews, then (with `confirm: true`) creates one Jira sub-task per duty, due on its legal start date, with the article and EUR-Lex link. Idempotent. |
| `list-classified-issues` | Lists classified work items, filtered by project, risk label, duty date or review state. |
| `publish-finding-to-graph` | Publishes the finding to Teamwork Graph through the ActPath findings connector. |

How to answer a question: when a tool returns `status: "needs_input"`, show `question.question` and the option
labels, then call the same tool again with the chosen option's `answersJson` unchanged. The skill file
[`skills/ai-act-screening/SKILL.md`](../skills/ai-act-screening/SKILL.md) gives an MCP client's model the same
rules as the Rovo agent (see [AGENT_GUARDRAILS.md](AGENT_GUARDRAILS.md)).

## Check it from the command line

```bash
node scripts/mcp-demo.mjs --check            # no sign-in needed
MCP_ACCESS_TOKEN=... node scripts/mcp-demo.mjs   # list tools, classify, ask/answer, what-if
```

`--check` sends no token and walks the chain an MCP client follows before sign-in. Result on 14 Dec 2026 against
the production app:

```
ok   Endpoint asks for OAuth sign-in (HTTP 401 with resource_metadata)
ok   Protected-resource metadata names an authorization server
ok   Authorization server supports dynamic client registration (https://mcp.atlassian.com/v1/register)
ok   Authorization server supports PKCE (S256)
```

The token for the full demo comes from a client that has signed in (for example MCP Inspector shows it). The
script sends it only in the `Authorization` header and never prints it.

## What was tested

- The tool handlers are the same functions the Rovo agent calls. They are covered by `npm test` and by the live
  evaluation set (`eval/conversations.json`, 45 conversations, `test/rovo/eval.live.test.js`).
- The MCP client in `src/rovo/mcpClient.js` (initialize, session id, paged `tools/list`, `tools/call`, 401/403
  messages, OAuth discovery) is unit-tested in `test/rovo/mcpClient.test.js`.
- OAuth discovery against the production endpoint: `--check` above.
- A signed-in call needs a person to complete the Atlassian consent page; it is step 6 in [e2e/E2E.md](../e2e/E2E.md).

## Test rovo:mcp with OAuth

| Step | Expected result |
| --- | --- |
| Enable the ActPath tools for the test site in Atlassian Administration. | The ActPath connector appears in Connected apps. |
| Connect a client to the Forge MCP endpoint and start OAuth. | The browser shows the Atlassian site selection and consent, then returns to the client. |
| List tools while signed in. | The tools declared by `actpath-mcp` appear. |
| Classify the demo hiring story with context. | The result cites Annex III, point 4(a), once the decisive facts are confirmed. |
| Ask the client to approve the work item. | The client has no approval tool. A person can record the review in Jira. |

The [Forge manifest](../manifest.yml) declares the `rovo:skill` named `ai-act-screening` and the
`rovo:mcp` module `actpath-mcp`. The app's Rovo actions are declared under `action`.

| Action | Use |
| --- | --- |
| `classify-ai-system` | Screen a supplied description. |
| `classify-jira-issue` | Screen one Jira item. |
| `classify-confluence-page` | Screen one Confluence page. |
| `save-classification-to-issue` | Save a Jira result on request. |
| `create-compliance-plan` | Preview or create Jira duty sub-tasks on confirmation. |
| `list-classified-issues` | List Jira items with a saved result. |
| `compare-what-if` | Compare a scenario with the current facts. |
| `classify-jira-issue-with-context` | Screen a Jira item using available Teamwork Graph context. |
| `publish-finding-to-graph` | Publish to the findings connector when a project admin asks. |
| `export-obligations-checklist` | Export a Markdown checklist with the legal citations. |
