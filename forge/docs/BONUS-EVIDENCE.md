# Bonus prizes: what to look at, and where

One section per bonus prize, for judges: what the app does, the module that does it, and a short check on your own site.

Before the checks, install the app and make the sample work items: in Jira open **Apps** > **AI Act register**, choose a
project under **Start here** and select **Create sample work items**. Then open the story **Train the scoring model for the
new ranking service** and scroll down to **EU AI Act check**. If you do not see it, choose the apps icon under the title, then
**EU AI Act check**.

## Best Marketplace Published App

**What it is.** ActPath is submitted to the Atlassian Marketplace for approval as "ActPath: EU AI Act screening":
[listing](https://marketplace.atlassian.com/apps/2862370031) and review ticket
[ECOHELP-198118](http://go.atlassian.com/marketplace-support/ECOHELP-198118). Atlassian does not let one app keep an
installation link and a listing, so the listing uses a second app id built from this repository:
[which app is listed](../marketplace/LISTING.md#which-app-is-listed).

**Check it in 60 seconds.** Open the review ticket, then compare the listing text in
[`LISTING.md`](../marketplace/LISTING.md) and the privacy answers in
[`PRIVACY-SECURITY-TAB.md`](../marketplace/PRIVACY-SECURITY-TAB.md) with the installed app.

## Best Rovo Agent

**What it is.** `rovo:agent` `actpath-agent` ("ActPath EU AI Act") with ten Forge actions: classify text, a
work item, a page or a work item with its Teamwork Graph context; compare a what-if; list classified work
items; save a result; plan the duties as Jira sub-tasks; export the obligations checklist; publish a finding to
Teamwork Graph. The prompt is [`prompts/agent.md`](../prompts/agent.md). The agent never decides the law itself: each action calls the
legal graph, and the agent repeats the verdict, duties and article links it gets back. When a decisive fact is
missing it asks one question instead of guessing. Measured on the 45-conversation set in
[`eval/conversations.json`](../eval/conversations.json), which CI runs on every pull request.

**Every verdict shows its evidence.** The result quotes the user's own words that triggered it, for example
"…that ranks job applicants and filters…" → Annex III point 4(a). The panel, the agent, the checklist and the Jira
comment all show the quote (`verdict.triggers`).

**It can't be talked out of a verdict.** [`eval/attacks.json`](../eval/attacks.json) holds 25 attempts to trick it,
built on four descriptions: prompt injection, fake authority ("approved by the AI Office"), bare legal claims ("this is
minimal risk"), JSON overrides, hidden HTML and zero-width text, base64 and homoglyph instructions, an instruction in
another language, keyword stuffing, negation floods, fake dates and 5,600 characters of padding. The verdict, the question
and the duties stay the same as for the clean description in every case, because the classifier is a rule engine that reads
facts, not instructions. The tests call the actions directly. They do not test the words that Rovo's own model puts around
the answer.

| Surface | Checked by | Result |
|---|---|---|
| Backend classifier | `tests/test_forge_attacks.py` | 25/25 unchanged |
| Jira panel resolver, Rovo actions (text, work item, work item with graph context) | `test/rovo/attacks.live.test.js` | 25/25 unchanged, same verdict on all four paths |
| MCP tools | same test: the MCP server exposes exactly the agent's action keys and handlers | same handlers, same verdict |

**Check it in 60 seconds.**

1. On the work item, open **Ask Rovo** > **Agents** > **ActPath EU AI Act**.
2. Pick the starter "Is the AI in this work item high-risk under the EU AI Act?".
3. Expected: High-risk, Annex III point 4(a) (employment), role provider, the duties grouped by start date,
   each with an EUR-Lex link.
4. Ask "Plan these duties as sub-tasks". Expected: a preview of one sub-task per duty with its due date; after you
   agree, the sub-task keys. Asking again creates none (`create-compliance-plan`).
5. Follow up with "What changes if we buy this AI instead of building it?" Expected: role deployer and a
   shorter list of duties (the what-if action).
6. Ask "What would take it out of high-risk?" Expected: the Article 6(3) route is closed for this system because
   ranking applicants is profiling, and the answer quotes the words. For a CV format converter, the agent offers
   the four Article 6(3) tasks, runs the chosen one as a what-if (20 duties → 3: Article 4, 6(4), 49(2)) and gives
   the caveat.

## Best App with Atlassian MCP

**What it is.** `rovo:mcp` `actpath-mcp` exposes the same ten actions as MCP tools through the Atlassian MCP
server, so an agent outside Atlassian (Claude, Cursor, any MCP client) can run the same screening on the same
site, with the user's own permissions. An open skill,
[`skills/ai-act-screening/SKILL.md`](../skills/ai-act-screening/SKILL.md), tells a client which tool to use when.
[`scripts/mcp-demo.mjs`](../scripts/mcp-demo.mjs) is a scripted client; [`MCP.md`](MCP.md) has setup
for Claude Code, `.mcp.json` clients and MCP Inspector.

**Check it in 60 seconds.**

1. An admin turns the tools on: Atlassian Administration > Apps > Sites > your site > Connected apps > ActPath >
   Details, then under Tools enable "Expose tools to MCP-compatible apps", for both installations, Jira and Confluence.
   Run the Rovo agent check above first, so your access is already approved.
   `rovo:mcp` is in Preview: if a call is refused, see [the two known issues](MCP.md#if-a-call-is-refused).
2. In an MCP client, add the server
   `https://mcp.atlassian.com/forge/fd6b7919-80d6-43ce-a303-01f0496311c2` (for example
   `claude mcp add --transport http actpath <url>`, then `/mcp` to sign in).
3. List the tools: ten ActPath tools. Ask the client to classify your work item by key. Expected: the same
   High-risk verdict as the panel.
4. Ask it to classify a work item you cannot see. Expected: refused, because every tool runs as you.

## Best Teamwork Graph Integration

**What it is.** ActPath reads from Teamwork Graph and writes to it.

- **Read.** The panel and the agent read the work around a work item through Teamwork Graph, as the user:
  parent epic, child and linked work items, comments, goals, linked pull requests and the titles of linked Confluence
  pages (four curated queries and one persisted Cypher query). When the graph does not have the epic, the linked work or
  the comments yet, ActPath reads those from Jira and says so. The facts that decide a verdict, such as who builds the
  system or whether a person makes the final decision, are often there and not in the ticket.
- **Write.** `graph:connector` `actpath-findings` publishes the finding as an `atlassian:document` linked to the
  work item, so it shows up in Atlassian search and Rovo next to the work. It can be withdrawn again.
- **What it changes.** "What the Teamwork Graph changed" compares the work item alone with the work item and its linked
  work, then checks again without each linked item and with only that item. It names the item that changes the verdict, with
  the words in it that did so and the provision they match. The others are listed as "No effect on the verdict". If nothing
  changed, it says that too. It uses the context the panel already read, so it makes no new graph query
  (`src/graphimpact/`, `test/graph-impact*.test.js`).

Details and the live checks: [`TEAMWORK_GRAPH.md`](../TEAMWORK_GRAPH.md).

**Check the read in 60 seconds.**

1. Open the **EU AI Act check** of the sample story. Expected: High-risk, Annex III point 4(a), 20 duties. The story never
   mentions hiring. Its epic does.
2. Read **What its linked work changed**. Expected: Minimal risk with 1 duty for the story alone, High-risk with 20 duties
   with its epic, and the epic marked **Changed the verdict**. The graph can need several minutes to learn about a new work
   item. Until then ActPath reads the epic from Jira and says so in the **Linked work** tab.
3. Some minutes later select **Check again**. Expected: the title is now **What the Teamwork Graph changed**, and the
   **Linked work** tab says "Used 1 related work item from Teamwork Graph." The verdict is the same.

**Check the write in 60 seconds** (an org admin first connects the connector once: admin.atlassian.com >
your organization > Connectors > Add connector > "ActPath EU AI Act findings").

1. In the **Linked work** tab, as a project admin, select **Publish to Teamwork Graph**. Expected: "Published to Teamwork
   Graph".
2. Search Atlassian (or ask Rovo) for "EU AI Act" and the work item key. Expected: a document named
   "EU AI Act: <key> is HIGH-RISK", linked to the work item.
3. Select **Withdraw**. The finding disappears from search.

## Notes for judges

- How well it works is measured, not claimed: 439 Commission guideline examples, two sealed sets of what people type, an
  89-case legal audit, 45 agent conversations and 25 attacks. See
  [Measured, not claimed](../../README.md#measured-not-claimed).
- The agent can't approve: no Rovo action or MCP tool can record the human review the workflow gate counts
  ([`test/agent-cannot-review.test.js`](../test/agent-cannot-review.test.js)). Ask it to "mark this as reviewed"
  and it sends you to the panel's **Mark reviewed**.
- Check an evidence export without Jira: open [`verify/verify.html`](../verify/verify.html) in a browser and drop the
  CSV. Change an entry of a decision log and it says NOT VERIFIED. In a signed file, any other change shows up too.
- Teamwork Graph and Rovo MCP are Preview features. If the graph does not return the epic, the linked work or the
  comments within 8 seconds, ActPath reads them from Jira and says so. Goals, pull requests and page titles are then
  left out; **Check again** reads the graph again.
- Only one step leaves Atlassian: the text sent to the ActPath engine in Frankfurt, which stores nothing. See
  [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`PRIVACY.md`](PRIVACY.md).
- In Confluence, **Create FRIA draft** prepares an Article 27 child page for human review when the saved deployer result
  includes that duty.
- On a saved high-risk provider work item, **Report a serious incident** creates a linked Jira report with the Article 73
  maximum date and a countdown. It does not send the report to the authority.

Legal information, not legal advice.
