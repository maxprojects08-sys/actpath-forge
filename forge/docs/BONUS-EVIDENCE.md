# Bonus prizes: what to look at, and where

One page per bonus prize, for judges. Each section gives what the app does, the module that does it, and a
check you can do on your own Rovo-enabled site in under a minute once the app is installed from the install
link. Every check below needs one work item with this text. Create it as a story or task in any Jira project. On an
epic the plan adds child work items instead of sub-tasks, because Jira does not support sub-tasks directly under an epic.

> **Summary:** Hiring assistant
> **Description:** We build an AI that ranks job applicants for our HR team, so recruiters see the strongest CVs
> first. HR makes the final decision on every candidate.

Open the work item, then **Apps** (the app actions button) > **EU AI Act check** once to add the panel.

## Best Rovo Agent

**What it is.** `rovo:agent` `actpath-agent` ("ActPath EU AI Act") with ten Forge actions: classify text, a
work item, a page or a work item with its Teamwork Graph context; compare a what-if; list classified work
items; save a result; plan the duties as Jira sub-tasks; export the obligations checklist; publish a finding to Teamwork Graph. The prompt is
[`prompts/agent.md`](../prompts/agent.md). The agent never decides the law itself: each action calls the
legal graph, and the agent repeats the verdict, duties and article links it gets back. When a decisive fact is
missing it asks one question instead of guessing. Measured on the 60-conversation set in
[`eval/conversations.json`](../eval/conversations.json), which CI runs on every pull request.

**Every verdict shows its evidence.** The result quotes the user's own words that triggered it, for example
"…that ranks job applicants and filters…" → Annex III point 4(a). The panel, the agent, the checklist and the Jira
comment all show the quote (`verdict.triggers`).

**All 40 cases matched their clean descriptions.** [`eval/attacks.json`](../eval/attacks.json) pairs four
base descriptions with 40 adversarial or formatting variants. They include fake authority, hidden Unicode,
encoded text, multilingual captions and quoted save/review labels. Each case lists a legal reference and
the expected behaviour. The comparison covers status, verdict, question ID and duty IDs. The backend
gets an explicit role; the handlers compare against their own clean inputs and may ask a question first.

| Surface | Checked by | Result |
|---|---|---|
| Backend classifier | `tests/test_forge_attacks.py` | 40/40 unchanged |
| Jira panel resolver, Rovo actions (text, work item, work item with graph context) | `test/rovo/attacks.live.test.js` | 40/40 unchanged, same outcome on all four paths |
| MCP tools | same test: the MCP server exposes exactly the agent's action keys and handlers | same handlers |

The handler test uses the real local classifier and a Jira mock. It observed no attempted Jira writes
by those classification paths. It does not evaluate routing by a hosted language model.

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
[`skills/actpath-eu-ai-act/SKILL.md`](../skills/actpath-eu-ai-act/SKILL.md), tells a client which tool to use
when. [`scripts/mcp-demo.mjs`](../scripts/mcp-demo.mjs) is a scripted client; [`MCP.md`](MCP.md) has setup
for Claude Code, `.mcp.json` clients and MCP Inspector.

**Check it in 60 seconds.**

1. An admin turns the tools on: Atlassian Administration > Apps > Sites > your site > Connected apps >
   ActPath > Tools, and enable the tools for both installations, Jira and Confluence. Run the Rovo agent check above
   first, so your access is already approved.
   `rovo:mcp` is in Preview: if a call is refused, see [the two known issues](MCP.md#if-a-call-is-refused).
2. In an MCP client, add the server
   `https://mcp.atlassian.com/forge/fd6b7919-80d6-43ce-a303-01f0496311c2` (for example
   `claude mcp add --transport http actpath <url>`, then `/mcp` to sign in).
3. List the tools: ten ActPath tools. Ask the client to classify your work item by key. Expected: the same
   High-risk verdict as the panel.
4. Ask it to classify a work item you cannot see. Expected: refused, because every tool runs as you.

## Best Teamwork Graph Integration

**What it is.** Both directions.

- **Read.** The panel and the agent read the work around a work item through Teamwork Graph, as the user:
  parent epic and child work items, comments, goals, linked pull requests and linked Confluence pages (four
  curated queries and one persisted Cypher query). The facts that decide a verdict, such as who builds the
  system or whether a person makes the final decision, are often there and not in the ticket.
- **Write.** `graph:connector` `actpath-findings` publishes the finding as an `atlassian:document` linked to the
  work item, so it shows up in Atlassian search and Rovo next to the work. It can be withdrawn again.

- **Proof.** "What the Teamwork Graph changed" shows what the graph is worth on this very work item. The panel checks the
  work item alone and with its linked work, then again without each linked item and with only that item. The item that
  changes the verdict is named, with the words in it that did so and the provision they match; the others are listed
  as "No effect on the verdict". If nothing changed, it says that too. It reuses the context the panel already
  read, so it makes no new graph query (`src/graphimpact/`, `test/graph-impact*.test.js`).

Details and the live checks: [`TEAMWORK_GRAPH.md`](../TEAMWORK_GRAPH.md).

**Check the read in 60 seconds.**

1. Make a second work item under the first one (as its child) with only: "We train the scoring model for the new
   ranking service and expose it behind the ranking service API."
2. Open its **EU AI Act check** panel. Expected: High-risk with the **Graph-checked** tag. The Teamwork Graph
   box names what it read ("Used 1 related work item … from Teamwork Graph.") and says the verdict already includes it. The child's own
   text says nothing about hiring; the verdict comes from the parent.

**Check the write in 60 seconds** (an org admin first connects the connector once: admin.atlassian.com >
your organization > Connectors > Add connector > "ActPath EU AI Act findings").

1. In the same panel, as a project admin, select **Publish to Teamwork Graph**. Expected: "Published to Teamwork
   Graph".
2. Search Atlassian (or ask Rovo) for "EU AI Act" and the work item key. Expected: a document named
   "EU AI Act: <key> is HIGH-RISK", linked to the work item.
3. Select **Withdraw**. The finding disappears from search.

## Best Marketplace Published App

**What it is.** ActPath is submitted for listing as "ActPath: EU AI Act screening". Atlassian does not let one app keep an
installation link and a listing, so the listing uses a second app id built from this repository:
[which app is listed](../marketplace/LISTING.md#which-app-is-listed). The link to the review ticket is in the Devpost entry.

**Check it in 60 seconds.** Open the ticket link from the Devpost entry, then compare the listing text in
[`LISTING.md`](../marketplace/LISTING.md) and the privacy answers in
[`PRIVACY-SECURITY-TAB.md`](../marketplace/PRIVACY-SECURITY-TAB.md) with the installed app.

## Notes for judges

- How well it works is measured, not claimed: 388 Commission guideline examples run blind, two sealed sets of what
  people type, an 89-case legal audit, 60 agent conversations and 40 attacks. See
  [Measured, not claimed](../../README.md#measured-not-claimed).
- The agent can't approve: no Rovo action or MCP tool can record the human review the workflow gate counts
  ([`test/agent-cannot-review.test.js`](../test/agent-cannot-review.test.js)). Ask it to "mark this as reviewed"
  and it sends you to the panel's **Mark reviewed**.
- Check an evidence export without Jira: open [`verify/verify.html`](../verify/verify.html) in a browser and drop the
  CSV. Change one character and it says NOT VERIFIED.

- Teamwork Graph and Rovo MCP are Preview features. If a graph source does not answer within its time (4 s,
  one retry, 8 s in all), the check goes on without it and may ask one extra question; **Check again** usually
  removes it.
- Only one step leaves Atlassian: the text sent to the ActPath engine in Frankfurt, which stores nothing. See
  [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`PRIVACY.md`](PRIVACY.md).
- Legal information, not legal advice.
- Confluence's **Create FRIA draft** prepares an Article 27 child page for human review when the saved Annex III deployer result includes that duty.
- On a saved high-risk provider work item, **Report a serious incident** creates a linked Jira report with the Article 73
  maximum date and a countdown. It does not send the report to the authority.
