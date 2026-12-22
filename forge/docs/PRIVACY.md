# ActPath for Jira and Confluence: privacy

Unless explicitly marked Marketplace edition, this page describes the judged/demo app.

ActPath screens a description of an AI system against the EU AI Act (Regulation (EU) 2024/1689) and shows the
risk class, the duties, their dates and the exact articles. This page says what data the Forge app reads, where it
goes, what it keeps and for how long. It describes the app in this repository as of 22 December 2026.

ActPath gives legal information, not legal advice.

## Who is responsible

The customer (the Atlassian site that installs the app) decides which work items and pages are checked, so it is
the controller of that content. The app developer acts as a processor for the one step that leaves Atlassian: the
classification call to the ActPath backend. Contact for privacy questions: peulapeulapeula@gmail.com.

## What the app reads

Reads that a person starts run as that person (`asUser`), so the app never sees anything they cannot see. Three paths run `asApp()`, because no person is present or the viewer may not be able to read the saved result: (1) the Confluence byline title reads the saved label of the page the viewer has open; (2) the edit triggers (`avi:jira:updated:issue`, `avi:confluence:updated:page`, with `ignoreSelf`) act only on a work item or page that already carries a saved ActPath result: they read its new text, re-check it with the backend and update only ActPath's own saved property (stale flag, re-check result, review state), plus a decision-log entry in Forge storage; (3) the Jira workflow validator reads the saved result and review of the work item being transitioned. None of them writes anything else.

| Where | What is read | When |
| --- | --- | --- |
| Jira work item | Summary, description, labels, issue type, project key, issue security level | Someone opens the "EU AI Act check" panel, or asks the Rovo agent or an MCP client to classify it |
| Confluence page | Title and body | Someone opens the byline item or asks the agent about the page |
| Teamwork Graph | For one work item: parent, child and linked work items (key, type, parent, summary, description), comments from the last 90 days, goals, pull requests, linked Confluence page titles. Linked work items and comments the graph does not return yet are read from Jira instead | Only the "with context" check, the panel's Teamwork Graph box and publishing |
| Jira and Confluence search | Work items and pages that already carry a saved ActPath result | The AI Act register page and the "list classified" action |
| "X-ray my backlog" on the AI Act register | How many work items the person can see, and the key, summary, description, labels, last change and saved ActPath result of the work items whose text names AI or a use the Act regulates, 60 checked per run. A work item added to the register is read again first, with its linked work as in the panel | Only when someone clicks **X-ray my backlog**, and **Add to the register** for the second reading |
| Edited work item or page (as the app) | The same fields as above, and the saved ActPath result | Only when an item that already carries a saved result is edited (automatic re-check) |

## What leaves Atlassian

One kind of request: `POST https://actpath-forge-api.vercel.app/api/forge/classify`, declared as the app's only external
fetch (`permissions.external.fetch.backend`, marked `inScopeEUD`). It carries:

- the text being classified: the work item summary and description, or the page title and body, and for the "with
  context" check a marked block of Teamwork Graph context capped at 6,000 characters (10,000 characters in total);
- the answers the person gave to ActPath's follow-up questions (role, Annex III points, yes/no facts) and
  an optional evaluation date.

Three features send this same request more than once for one click or view: "X-ray my backlog" once or a few times per work
item it checks, "Find a version you can ship" for each changed wording of the same text, and "What the Teamwork Graph
changed" for the same text with parts of its linked context left out.

Names, account ids, email addresses, the site URL and work item keys are not separate classification fields.
Jira mentions are replaced by a neutral placeholder. E-mail addresses, web links and Atlassian account ids written in
the text are replaced by `[email]`, `[link]` and `@person` before it is sent. Names and other personal information in
ordinary text go with it, including in linked context. Remove anything unnecessary before running a check.

The backend classifies the text with a rule-based matcher and a legal graph. It does not call a language model or
any other third party for this endpoint, does not store the text and does not log request bodies. It is hosted on
Vercel; the function region is pinned to Frankfurt (`fra1`, `vercel.json`), so the text is processed in the EU.
Vercel keeps standard request metadata (time, path, status, IP address) in its platform logs for a short period.

The same request is sent, as the app, when a work item or page that already carries a saved result is edited, to re-check its new text.

A health check (`GET /api/health`) is sent when a panel or the AI Act register opens, when samples are created and by the setup check, to wake the backend. It carries no content.

## What the app stores, and where

| What | Where | Contents | Removed by |
| --- | --- | --- | --- |
| Saved result on a work item | Jira issue property `actpath-classification`, an `aiact-*` label and one comment | Risk class, role, Annex III points, next date, duty count, cited articles, the answers given, date saved, and in the property the name and date of each duty and the account ID of whoever saved it. The comment also quotes up to three short phrases of this work item that led to the result; words that come from linked work are never quoted, because not everyone who can open this item may see that work | Deleting the label, comment or property, or the work item |
| Saved result on a page | Confluence content property `actpath_classification` and an `aiact-*` label | Same fields plus the page title | Deleting the property or label, or the page |
| Teamwork Graph finding (only when a project admin clicks Publish or asks the agent) | Teamwork Graph, through the app's connector, as an `atlassian:document` | Work item key and link, verdict, duties, articles, dates. Never the work item's description, comments or context | "Withdraw" in the panel, or disconnecting the connector |
| Recent answers (cache) | Forge storage (`storage:app`), key `classify:v1:<SHA-256 of the request>` | The API's answer to one request: verdict, duties, articles, dates and the short phrases ActPath matched (for example "job applicants"). The title the API derives from the text is dropped before storing, so no sentence of the work item or page is kept. Used for 6 hours, then ignored. The entry expires at the same time, and Forge deletes it within 48 hours | Uninstalling the app deletes all Forge storage |
| Work items saved a moment ago | Forge storage (`storage:app`), key `saved-now:<work item id>` | The time of the last save, so the register can list the result before Jira's search knows it. No key, name, verdict or account ID | Expires after 10 minutes; uninstalling the app deletes all Forge storage |
| Guided tour preference | Forge storage (installation-scoped, key `tour:v1:<SHA-256 of account ID>`) | Dismissal flag and current step number under the same prefix; no content, never sent to the backend | Uninstalling the app deletes all Forge storage |
| Linked-context snapshot (Jira panel only) | Forge storage (`storage:app`), key `twg-panel-v1:<random token>` | The exact enriched work item description, bounded linked work item/comment/page text, source summaries and work item identity, together with the current account ID, cloud ID and a fingerprint of the work item text and parent. Scope: the same signed-in user and site, same work item, unchanged text and parent. Used to keep the context consistent for follow-up answers, saves, date comparisons and compliance plans | Logical expiry after 10 minutes; Forge KVS TTL requests deletion after 10 minutes (physical deletion is asynchronous). Uninstalling removes Forge storage |
| Connector connection ids | Forge storage (`storage:app`, key `twg-connections`) | Opaque ids Atlassian sends when an admin connects the connector | Disconnecting; all Forge storage is deleted when the app is uninstalled |
| Decision log | Forge storage (`storage:app`), key `decisions:issue:<id>` or `decisions:page:<id>` | One hash-chained entry per save, edit after a save, or review: time, action, verdict, SHA-256 fingerprint of the text and the previous entry's hash. Entries hold no names, account ids or text. For work items the log also keeps the account ID of whoever saved last, for separation of duties; it is not shown or exported with the entries. At most 300 entries per item | Uninstalling the app deletes all Forge storage |
| Workflow policy | Forge storage (`storage:app`), key `actpath-settings` | Site rules and a hash-chained log with the policy fingerprint, time and administrator's Atlassian account ID. Up to 300 policy changes. Confluence keeps its own copy, for the settings of its own page | Uninstalling the app deletes all Forge storage |
| Reviews the gate counts | Forge storage (`storage:app`), key prefix `independent-reviews:` | Each reviewer's latest review of the work item. Contains an Atlassian account ID, time, risk level and text fingerprints | Updated by that reviewer or deleted when the app is uninstalled |
| Sample creation ledger | Forge storage (project and sample-role keys) and a unique Jira sample-attempt label | A pre-create random marker and its time, then the confirmed Jira issue ID and marker; a short-lived per-project operation lock. No issue text | Confirmed sample record removed on successful reset; an unresolved attempt is kept for at least ten minutes to prevent duplicate creation, and the next run then replaces it; app storage is deleted on uninstall |
| Compliance plan (only when a person clicks Create plan or asks the agent) | Jira sub-tasks under the work item (child work items under an epic), labels `actpath-plan` and `actpath-duty-<id>` | One sub-task per duty: the duty title and summary, article and EUR-Lex link, and the date it applies from as due date where the project allows it | Deleting the sub-tasks |
| System dossier (only when a person clicks Create system dossier) | A Confluence child page "AI Act dossier: <page title>" | Annex IV headings, the verdict, duties and articles, a SHA-256 fingerprint of the source text | Deleting the page |
| FRIA draft (only when a person clicks Create FRIA draft) | A Confluence child page "AI Act FRIA: <page title>" | The Article 27 elements, the Annex III use, the purpose and affected groups stated on the source page (its description when no purpose is stated), the duty's date and a SHA-256 fingerprint | Deleting the page |
| EU database registration draft (only when a person clicks Create EU database registration draft; an admin can switch it off) | A Confluence child page "AI Act registration: <page title>" | The Article 49 and Annex VIII fields, filled only with labelled facts from the source page, such as a deployer name or contact details; the rest marked *To complete* | Deleting the page |
| Serious incident report (only when a person submits the form) | A linked Jira work item with the label `actpath-incident`, and Forge storage (`storage:app`), key `incident-request:<SHA-256>` | Work item: the system's key and summary, incident type, awareness date, Article 73 due date and the quoted law. Storage: the dates, incident type and report key, to prevent duplicates; no summary or description | Deleting the work item; Forge KVS TTL requests deletion of the storage record after 7 days |
| Version to ship (only when a person clicks **Add this version to the work item**) | One Jira comment, and Forge storage (`storage:app`), key `ship-version:<SHA-256>` | Comment: the proposed wording, the verdict before and after, and the articles. Storage: the comment's id for ten minutes, so a second click posts nothing | Deleting the comment |
| Totals of "Beat the law" | Forge storage (`storage:app`), keys `quiz:v1:totals` and `quiz:v1:lock` | For the whole site: rounds played, right answers, how often each case was missed, first and last day. No account ID, no name, no single round and no time of day; nobody can read from it who played. The lock holds a random number and a time while a round is being added | Uninstalling the app deletes all Forge storage |
| Lock while the X-ray adds a result | Forge storage (`storage:app`), key `xray-save:<work item ID>` | A time, so that two people who add the same work item at the same moment do not write two comments | Deleted when the result is written, or by its TTL of one minute |
| Evidence export | Forge storage (`storage:app`), key `export:<random token>` | The CSV a user asked for from the AI Act register: the register rows they could see (names of work items and pages, verdicts, dates, fingerprints, decision logs) | Expires after 10 minutes |
| Audit binder export (only when a person clicks it; an admin can switch it off) | Forge storage (`storage:app`), keys under `audit-binder:<random token>` | The requested PDF with the selected visible results, compliance plan counts, recorded dossier links and a verifiable evidence CSV attachment | Expires after 10 minutes |

Results are only saved to Jira, Confluence or Teamwork Graph when a person clicks Save, Add to the register or Publish, or asks the agent to. After that, an edit to the work item or page re-checks its new text automatically and updates only ActPath's saved property on it (marked stale, with the re-check result). Viewing a result saves nothing to Jira, Confluence or Teamwork Graph. Inside Forge storage, the answer cache and (for Jira linked-context checks) the scoped 10-minute snapshot above are written. A fresh check still uses the gathered linked text if the snapshot write fails, but has no reusable snapshot token; a later action may need a fresh read. An expired or unavailable existing snapshot is refused and the panel asks the user to check again. Saved results also keep a SHA-256 fingerprint of the text they were for (`textHash`), so an edit afterwards can be noticed; the fingerprint cannot be turned back into the text.

## Who can see saved results

Issue properties, labels and comments follow the work item's own permissions. Confluence properties follow the
page's permissions. A Teamwork Graph finding is visible to everyone in the workspace who can search, so publishing
is limited to project admins and is refused for work items under an issue security level.

## Retention and deletion

The backend keeps nothing. Saved results stay in Jira, Confluence and Teamwork Graph until someone deletes them as
described above; uninstalling the app does not delete them, because they belong to the customer's content.

## Personal data and GDPR

The app is meant for descriptions of AI systems, not for personal data. If a work item or page holds personal data,
that text is sent to the backend for the duration of the request only. Data subject requests are handled in Jira and
Confluence, where everything the app saves lives. No data is sold or used to train models.

## Changes

Changes to this page are made in the repository and listed in its history.

## Marketplace edition (ActPath EU AI Act)

The sections above describe the judged/demo app, which still processes classification text on the documented
Vercel backend in Frankfurt (EU region `fra1`). The next Marketplace twin version has a different data flow,
described in [RUNS-ON-ATLASSIAN.md](RUNS-ON-ATLASSIAN.md).

- The same rule engine and legal graph run inside Atlassian Forge (bundled Pyodide and Relate WebAssembly).
  Work item and page text, linked context and follow-up answers stay in Atlassian for processing; there is no
  external fetch or remote classifier at runtime. Build-time dependencies are downloaded and verified before
  packaging, not while handling customer data.
- The twin retains the normal Atlassian product permissions and Forge storage described above. It reads and
  writes Jira, Confluence and Teamwork Graph on the same permission basis; no new external processing or
  storage is introduced. There is no model training on customer data.
- For the twin, a user-requested evidence CSV is returned directly to that signed-in user's browser from the
  resolver, not stashed behind a download token or web trigger. The browser may save the file locally; its
  handling thereafter is up to the customer. This is an intentional export, not app egress to a remote service.

The Marketplace edition is **built to qualify for Runs on Atlassian; eligibility is confirmed by `forge eligibility`
after deploy**. This describes the next twin version, not a deployed or verified badge. The judged/demo app's
Vercel flow and existing evidence web trigger remain as documented above.
