# Panel and click budgets

Run from `forge/` after `npm ci`:

```sh
node --test --experimental-test-module-mocks test/perf-budget.test.js
```

The test prints a JSON diagnostic per load and is included in `npm test`. It mounts
the actual Jira issue panel and Confluence page panel, connects the bridge to the
real resolver definitions and waits for **all** automatic requests to settle.
It checks for a usable result and, on Jira, the expected graph evidence. An error
or a dropped source cannot count as a faster load.

## Measured loads

The cases use `twg-demo-context.json` and `classified-high-risk.json`, without an
existing action plan and, except in the last Jira row, without a saved result.
Cold starts with empty mock KVS; cached remounts the same panel for the same user
with KVS retained. The linked-pages case also configures the persisted Teamwork
Graph (TWG) query. No actual site, production customer data or live service is
involved.

The panels are mounted the way the app runs them: the components of every tab are
built at once, also those of the closed tabs (`support/forge-react-eager-tabs.js`).

| Panel | Cache | Bridge calls | Product REST | Backend | TWG | Mock ms |
|---|---|---:|---:|---:|---:|---:|
| Jira | Cold | 5 | 4 | 2 | 4 | 110 |
| Jira | Cached | 5 | 4 | 1 | 4 | 60 |
| Jira + linked pages | Cold | 5 | 4 | 2 | 5 | 110 |
| Jira + linked pages | Cached | 5 | 4 | 1 | 5 | 60 |
| Jira, saved result | Cached | 5 | 4 | 1 | 4 | 60 |
| Confluence | Cold | 3 | 3 | 2 | 0 | 60 |
| Confluence | Cached | 3 | 3 | 1 | 0 | 10 |

| Panel | Cache | Bridge requests (B) | Bridge replies (B) | Backend bodies (B) | TWG queries (B) |
|---|---|---:|---:|---:|---:|
| Jira | Cold | 80 | 11,461 | 458 | 1,561 |
| Jira | Cached | 80 | 11,438 | 0 | 1,561 |
| Jira + linked pages | Cold | 80 | 11,689 | 515 | 2,245 |
| Jira + linked pages | Cached | 80 | 11,666 | 0 | 2,245 |
| Jira, saved result | Cached | 80 | 14,131 | 0 | 1,561 |
| Confluence | Cold | 2 | 10,321 | 170 | 0 |
| Confluence | Cached | 2 | 10,298 | 0 | 0 |

Bytes are totals per load, measured as UTF-8 compact JSON for bridge arguments
and replies, the actual serialized backend request bodies, and TWG
`{query, variables}` pairs. An absent payload costs zero. These are not wire
sizes: no bridge metadata, headers, compression or REST response bodies.
The fixture ceilings are 128 B in and 16 KiB out at the bridge (18 KiB with a
saved result, which is sent along), 1 KiB of
backend bodies cold (zero cached) and 4 KiB of TWG queries on Jira (zero on
Confluence). They allow minor content changes, not additional round trips.

The clock advances in 5 ms steps. Product REST takes 10 ms per call, each
parallel TWG query 30 ms, backend health 5 ms and classification 50 ms. Bridge,
KVS and rendering have no simulated delay. The time ceilings above catch
accidentally serialized calls, **not** real-world latency, cold starts or SLAs.

## Clicks after the check

One check answers everything a person does with it. The panel asks for the full list
of duties once, and save, plan and dossier find that answer in Forge storage. The
numbers left of the arrow come from the same clicks on commit `600fffd`, 22 Dec 2026.

| Click | Product REST | Backend | Mock ms |
|---|---:|---:|---:|
| Jira: save | 5 → 4 | 0 | 50 → 40 |
| Jira: preview the plan | 2 | 0 | 20 |
| Jira: create the plan | 4 | 0 | 40 |
| Jira: read the saved state | 2 → 1 | 0 | 20 → 10 |
| Confluence: save | 5 | 1 → 0 | 100 → 40 |
| Confluence: create the dossier | 3 | 1 → 0 | 80 → 30 |
| Confluence: read the saved state | 2 | 0 | 20 → 10 |
| Register: 12 work items, 3 pages | 5 | 0 → 1 | 20 |
| Register: export them as CSV | 5 | 0 | 20 |
| Slowest check: graph and backend silent | 3 | 2 | 30,200 → 23,500 |

- Confluence save and dossier: only the first of the two asked the backend again. It
  got the short list, so a dossier named at most 12 duties. It now names all of them.
- The call of the register is the wake-up (`GET /api/health`, no content). It is not
  awaited: the test keeps it silent for a minute and the list is as fast as before.
- Forge stops a panel call after 25 seconds. The slowest check used to run into that
  limit. It now ends before, with ActPath's own message, and still tries twice.
- The export reads the decision logs together, no longer one after the other. The
  table does not show it, because storage has no simulated delay.

## Closed tabs

A work item with a saved result used to load its human review, its incident clock
and, without context from the check, the Teamwork Graph strip as well. They are now
read when their tab is opened. The same case measured with the panel as it was
before the tabs: 6 bridge calls and 8 product REST calls; now 5 and 4. A provider's
high-risk result saves one more bridge call (`incidentState`).

UI Kit does not do this by itself. `Tabs` is a host element there: the components
of every panel are built when the tabs are, and only their drawing waits for the
click. `PanelTabs.jsx` builds a tab marked `lazy` the first time it is opened.

The saved verdict, from the `issueState` or `pageState` reply, is on screen while
`classifyIssue` or `classifyPage` still runs. When the check asks a question that
the saved result already answers, the panel sends that answer once: one more check
instead of asking the user again.

## Why these calls remain

- Jira invokes `tourState`, `warmUp`, `classifyIssue`, `issueState` and
  `planPreview` (existing plans only). Confluence invokes `warmUp`,
  `classifyPage` and `pageState`. A cache hit saves the classifier call,
  not the health check or product reads.
- The Jira panel now uses the numeric ID already read as the current user for
  graph queries. Removing a redundant `fields=security` lookup reduced Jira
  REST calls from five to four and saved one simulated 10 ms round trip on
  both cold and cached loads. Publication still fetches the security level
  and rejects restricted work items; a separate test checks that boundary.
- The plan resolver must re-read the work item as the current user and validate
  its snapshot before looking up an existing plan. It does not trust browser
  input or repeat the TWG reads. The other product read is the work item with its
  saved classification, in one call.
- Confluence reads the page for the check, and the page and the saved property for
  the saved state. The last two run at the same time: one read more on a page without
  a saved result, one round trip less on a page that has one.
