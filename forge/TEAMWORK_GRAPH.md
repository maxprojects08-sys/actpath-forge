# ActPath and Teamwork Graph

## What the Teamwork Graph changed

A story says only: "We train the scoring model for the new ranking service and expose it behind the ranking service API."
Alone it is **Minimal risk**, with 1 duty. Its epic says that the model ranks job applicants. With the epic it is
**High-risk** under Annex III, point 4(a), with 20 duties.

<img src="docs/screenshots/teamwork-graph-changed.png" width="520" alt="The panel compares the work item alone, minimal risk, with its linked work, high-risk, and names the epic that changed the verdict">

The picture is the app's own component with sample data. The panel shows this on your own work item. It runs the same check
on the work item alone and with its linked work, then again without each linked item and with only that item (up to five
items one by one, the rest as a group). The item that changes the verdict is marked **Changed the verdict**, with the words
that did it and the provision they match. The others are listed under "No effect on the verdict".

The comparison reuses the context the panel already read, so it makes no new graph query.
Code: `src/graphimpact/`. Tests: `test/graph-impact-panel.test.js` and, against the real engine in CI,
`test/graph-impact.live.test.js`.

### Check it in 60 seconds

1. In Jira open **Apps** > **AI Act register**, choose a project under **Start here** and select **Create sample work
   items**.
2. Open the story **Train the scoring model for the new ranking service**, choose the apps icon under its title and
   **EU AI Act check**. Expected: High-risk, Annex III point 4(a), 20 duties.
3. Read **What its linked work changed**. "This work item alone" is Minimal risk. "With its linked work" is High-risk. The graph can need several
   minutes to learn about a new work item. Until then ActPath reads the epic from Jira, says so in the **Linked work** tab
   and gives the graph no credit for it.
4. Some minutes later select **Check again**. The title becomes **What the Teamwork Graph changed**, and the **Linked work**
   tab says "Used 1 related work item from Teamwork Graph." The verdict is the same.
5. Optional, as a project admin and after an organization admin has connected the connector: select **Publish to Teamwork
   Graph** in the same tab, then search Atlassian for "EU AI Act" and the work item key.

## Both directions

ActPath uses Atlassian Teamwork Graph in both directions:

1. **Read.** Before it classifies a Jira work item, ActPath asks Teamwork Graph for the work around it: the parent
   epic, child and linked work items, recent comments, goals, linked pull requests and, through a persisted query, the
   titles of linked Confluence pages. The facts that decide a verdict (who the system affects, whether a person takes the
   final decision, whether the team builds the AI or buys it) are often there and not in the work item's description. With
   them ActPath asks fewer questions, and the verdict rests on more facts.
2. **Write.** A classification can be published back into the graph as an `atlassian:document`, through the app's
   `graph:connector`, associated with the work item it screens. The finding then sits next to the work item in
   Atlassian search and Rovo, and other apps and agents can read it from the graph.

Legal conclusions still come only from the ActPath legal graph API. Teamwork Graph supplies facts about the system,
never law.

## Code

| File | What it does |
| --- | --- |
| `src/twg/queries.js` | The four curated GraphQL queries, the persisted Cypher query, and the scopes they need. |
| `src/twg/context.js` | Runs each source on its own (4 s per try, one retry on a timeout, a 5xx or "temporarily unavailable", 8 s for all sources together), turns results into a capped, clearly marked context block, and reports what was used. Pure and unit tested. |
| `src/twg/jira-fallback.js` | Reads the parent, linked and child work items and the comments from Jira when the graph does not return them. |
| `src/twg/findings.js` | Builds the `atlassian:document` for a finding, keeps connector connection ids, publishes and withdraws findings. Pure and unit tested. |
| `src/twg/index.js` | Forge glue: `api.asUser().requestTeamworkGraph`, `@forge/teamwork-graph`, `@forge/kvs`, the two Rovo/MCP actions and the panel resolver helpers. |
| `scripts/register-twg-queries.mjs` | Registers the persisted Cypher query for this app and prints the `forge variables set` command. |
| `scripts/seed-twg-demo.mjs` | Creates the demo epic, story, comment and linked Confluence page (idempotent). |
| `src/graphimpact/` | "What the Teamwork Graph changed": the same check without the linked work, without each item and with only that item. |
| `test/twg-*.test.js`, `test/graph-impact*.test.js` | Tests with a fake graph, a fake Jira and a fake connector client. The live test runs against the real engine in CI. |

Rovo/MCP actions: `classify-jira-issue-with-context` (preferred by the agent on a work item) and
`publish-finding-to-graph`. Panel resolver functions: `graphContext`, `publishFinding`, `withdrawFinding`.

## How it behaves when something is missing

- **A scope was not granted, or the site has no such data.** Teamwork Graph answers with empty results, not an
  error. That source is reported as `empty` and the rest still run.
- **A query fails or times out.** That source is reported as `error` with the message. The others still run.
- **The work item is new, or the graph refuses reads for a while.** Teamwork Graph can take minutes to learn about new
  work. When it returns no linked work, not the item's own parent, or no comments, ActPath reads them from Jira as the
  same user, with the same `read:jira-work` scope as the work item itself. The source is marked `via: "jira"`, and the
  summary says so: "Used 1 related work item from Jira. Teamwork Graph can take a while to show new work." Goals, pull
  requests and Confluence pages come from the graph only. Comments restricted to some people are left out.
- **Neither the graph nor Jira answers.** ActPath classifies the work item's own text and says so in
  `teamworkGraph.summary`. Teamwork Graph never blocks a classification.
- **The persisted query is not registered.** The linked Confluence pages source is skipped. The four curated
  sources need no registration.
- **No admin connected the connector.** `publish-finding-to-graph` still classifies and returns
  `publication.reason: "not_connected"`.
- **Too much context.** Each source contributes at most 6 items, and the block is capped at 6,000 characters, so the
  total stays within the 10,000 characters ActPath screens. Only what actually fits is reported as used.

## Privacy

- Every read runs as the current user (`asUser`), so ActPath only sees what that user can see. Teamwork Graph does
  not allow `asApp` calls.
- Published findings are visible to the whole site (`ATLASSIAN_WORKSPACE`). So a finding never repeats the work
  item's summary or description: it holds the key, the verdict, the duties with articles and dates, and the
  provenance. Work items under an issue security level are refused.
- The panel resolvers re-read the work item and re-run the classification on the server. Nothing the browser sends
  is published.
- The registration script reads the API token from the environment and never prints or stores it.

## What a new customer has to do

Tried on a site with no earlier install, on 14 December 2026.

- Nothing to do for reading the graph. The Teamwork Graph scopes are accepted with the install. The persisted
  linked-pages query is owned by the app, not the site, so the key in the production variable
  `TWG_QUERY_KEY_LINKED_PAGES` works on any site. On the first open the panel read the epic, the comment and the
  linked Confluence page, and the context check answered High-risk with 20 duties. The panel's main verdict includes the
  graph context from the first opening.
- Open the panel once per work item view: the work item's app actions button, then "EU AI Act check" (standard
  Jira behaviour for issue panels).
- One admin step for publishing: an org admin connects the findings connector (step 4 below). Until then Publish
  says so and points to the right page. After connecting, Publish answered "Published to Teamwork Graph".
- Uninstalling the app removes the connector connection, so after a reinstall step 4 is needed again.

The steps below are for developers who deploy their own copy of the app.

## Setup for your own copy

1. Install and deploy as usual: `npm install`, `forge deploy`, `forge install --site <site>.atlassian.net
   --product jira`. Accept the new scopes. If the app was installed before, run `forge install --upgrade`.
2. **Grant the Teamwork Graph scopes.** An org admin checks them under Atlassian Administration, Apps, Connected
   apps, ActPath. Scope changes take about a minute to propagate.
3. **Register the persisted query** (optional; it adds linked Confluence pages):
   ```bash
   cd forge
   node scripts/register-twg-queries.mjs --site <site>.atlassian.net          # dry run
   node scripts/register-twg-queries.mjs --site <site>.atlassian.net --send   # needs ATLASSIAN_EMAIL / ATLASSIAN_API_TOKEN
   forge variables set TWG_QUERY_KEY_LINKED_PAGES <queryKey>
   forge deploy
   ```
   The endpoint refuses API tokens (HTTP 401). What worked on 14 Dec 2026: signed in to the site in a browser, run
   `fetch('/gateway/api/twg/cypher-queries', {method: 'POST', headers: {'Content-Type': 'application/json',
   'X-Query-Context': 'ari:cloud:jira::site/<cloudId>'}, body: JSON.stringify(<the body the dry run prints>)})`
   from the browser console on that site. It answers 201 with the `queryKey`. The TWG Labs Query Builder,
   "Saved queries" tab, is the alternative.
4. **Connect the findings connector.** As an org admin: Atlassian Administration, your organization, Connectors,
   Add connector, "ActPath EU AI Act findings", answer the short questionnaire, name the connection, Connect
   (verified 14 Dec 2026). ActPath stores the connection id it receives.

## Verified and unverified

Verified against the installed SDK typings (`@forge/api` 8.6.0, `@forge/teamwork-graph` 5.4.2, `@forge/kvs` 2.1.4):
the `requestTeamworkGraph(query, variables)` signature, the `setObjects` and `deleteObjectsByExternalId` request
shapes, the `atlassian:document` object shape and the `associations` shape. The code bundles together with the
rest of the Forge app.

Verified live on 14 December 2026 on our demo site, signed in as a user (browser session, same endpoint the app calls):
the four curated queries in `queries.js` pass schema validation and return data for the demo story
(`jiraWorkItemHierarchy` returns the parent epic with its description, `jiraWorkItemComments` with `since: "P90D"`
returns the comment as plain text, `jiraWorkItemGoals` and `jiraWorkItemDevelopmentArtifacts` return empty
connections). The endpoint needs an `X-Query-Context` site ARI (`ari:cloud:jira::site/<cloudId>` works), which
`requestTeamworkGraph` adds from the Forge runtime, and an operation name shaped `company_operation`, which every
query here has. The persisted Cypher query registered (201) once its relationship was made directed: the registry
answers "Bidirectional relationships are not supported" to `-[:rel]-`. `customQuery` validates, but running it
needs an app token ("Caller token has no targetAudience claim"), so it is only exercised from the deployed app.

End to end in the deployed app (14 Dec 2026, 10:00 UTC, backend `actpath-forge-api.vercel.app`): on the demo story the
issue panel showed "Used 1 related work item, 1 comment and 1 linked Confluence page from Teamwork Graph.", so
the saved Cypher query (UNION of both directions) returns the page too. With that context the verdict was High-risk with
20 duties. Publishing first answered "not connected" because no admin had connected the connector yet.

Write half, same day after an org admin connected the connector (Atlassian Administration, organization,
Connectors, Add connector, "ActPath EU AI Act findings"): Publish answered "Published to Teamwork Graph", the Forge
log showed "Teamwork Graph connection created; 1 active.", and Rovo search with the "ActPath EU AI Act findings"
filter returned the document "EU AI Act: PLAT-33511 is HIGH…". Withdraw answered "The finding was removed from
Teamwork Graph." The admin dialog then said the connector declared no capabilities, so the manifest now declares
them (`replicatesPermissions: false`, `syncFidelity: upsert`, `supportsIncrementalSync: false`): findings are pushed
one at a time on Publish, are visible to the whole workspace, and are replaced or deleted by key. The Rovo ActPath agent
on the demo story used the epic, the comment and the linked page and answered High-risk
(Article 6(2), Annex III 4(a)) for the provider role, with 20 duties and the 2027-12-02 deadline, without asking a
follow-up question. Alone, the story is Minimal risk with 1 duty. That is the gap the Teamwork Graph context closes.

Whether the page link is stored in the `content_entity_links_entity` direction the remote link creates is not known, which
is why the query matches both directions with `UNION`. The Teamwork Graph API is in Preview, so field names can change with
a month's notice in its changelog.

Sources: [Call the Teamwork Graph API](https://developer.atlassian.com/platform/teamwork-graph/call-the-teamwork-graph-api/),
[Curated queries](https://developer.atlassian.com/platform/teamwork-graph/curated-queries/),
[Persisted Cypher queries](https://developer.atlassian.com/platform/teamwork-graph/persisted-cypher-queries/),
[Scopes](https://developer.atlassian.com/platform/teamwork-graph/scopes/),
[Teamwork Graph connector module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/teamwork-graph-connector/),
[Build a Teamwork Graph connector](https://developer.atlassian.com/platform/teamwork-graph/build-a-teamwork-graph-connector/),
[Querying ingested data](https://developer.atlassian.com/platform/teamwork-graph/querying-ingested-data/),
[Changelog](https://developer.atlassian.com/platform/teamwork-graph/changelog/).
