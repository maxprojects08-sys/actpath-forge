# Marketplace Privacy & Security tab and app security questionnaire: answers

Paste-ready answers for the ActPath listing, in the order of Atlassian's
[Privacy & Security tab](https://developer.atlassian.com/platform/marketplace/security-privacy-tab/) and the Forge
[app security questionnaire](https://developer.atlassian.com/platform/marketplace/app-security-questionnaires/)
(both checked 14 Dec 2026). Every answer matches [PRIVACY.md](../docs/PRIVACY.md) and [SECURITY.md](../docs/SECURITY.md);
change those first if the app changes. peulapeulapeula@gmail.com is the listing's support address.

## Privacy & Security tab

### Data storage and processing

| # | Question | Answer |
| --- | --- | --- |
| 1 | Does your app store End-User Data outside Atlassian products and services (excluding logs)? | **No.** Saved results live in the customer's Jira, Confluence and Teamwork Graph; the 6-hour cache lives in Forge storage. |
| 2 | Does your app process End-User Data outside Atlassian or the end-user's browser (excluding logs)? | **Yes.** Data types: the text being classified (work item summary and description, or page title and body, plus up to 6,000 characters of Teamwork Graph context) and the user's answers to ActPath's questions (role, Annex III points, yes/no facts). User mentions, e-mail addresses, web links and account ids are replaced by placeholders; ActPath adds no names, site URL or work item keys. Names written in the text itself are sent with it. Processed for the duration of one request, not stored. |
| 3 | Does your app log End-User Data? | **No.** The app and backend log error messages and counts only, never content. |
| 4 | Does your app process or store End-User Data in logs outside Atlassian? | **No.** |
| 5 | Does your app store End-User Data after uninstall? | **No.** Forge storage (the cache) is deleted on uninstall. Results the customer saved stay in their own Jira and Confluence content, which the app does not control. |
| 6 | Custom retention period on request? | **No.** (Nothing is retained outside the customer's products.) |
| 7 | Privacy-enhancing technologies? | **Yes:** data minimisation (only the text being classified leaves Atlassian; mentions pseudonymised to a placeholder), hashed cache keys, no persistence on the backend. |
| 8 | Does your app expose remote REST APIs? | **No.** The app does not expose an API that accesses customer data. Its backend endpoint (`POST https://actpath-forge-api.vercel.app/api/forge/classify`) only classifies the text in the request and returns the result; it reads no customer data and stores nothing. The one Forge web trigger (`actpath-evidence-download`) only serves the CSV a signed-in user has just exported from the AI Act register, for the random 192-bit token that export created, and only for 10 minutes. |
| 10 | Full disk encryption at rest for End-User Data stored outside Atlassian? | **Not applicable / No data stored outside Atlassian.** (If the form forces Yes/No: Yes; the hosting provider encrypts disks at rest, and the backend writes no End-User Data.) |
| 11 | Does your app access PATs, user passwords, or other shared secrets? | **No.** |

### Third parties

| # | Question | Answer |
| --- | --- | --- |
| 12 | Does your app share End-User Data with third parties (sub-processors)? | **Yes.** Vercel Inc. (vercel.com), hosting provider of the backend. Processing location: Frankfurt, Germany (function region `fra1`). Purpose: runs the stateless EU AI Act classification of the text in each request; nothing is stored. |
| 13 | Does your app share logs containing End-User Data with third parties? | **No.** (Vercel keeps standard request metadata: time, path, status, calling IP, which is Atlassian's egress address, not the end user's.) |

### Data residency

| # | Question | Answer |
| --- | --- | --- |
| 15 | Data residency | **"Stores End-User Data exclusively within Atlassian products that support data residency (including Forge)."** |
| 16 | Supports migrating in-scope data between residency locations? | **Yes**, it follows the host product and Forge storage. (If unsure, answer No: the app holds no data of its own.) |

### Privacy law

| # | Question | Answer |
| --- | --- | --- |
| 17 | GDPR data controller? | **No.** The customer is the controller of its content. |
| 18 | GDPR data processor? | **Yes.** "The text of the work item or Confluence page a user asks ActPath to classify, processed in the EU (Frankfurt) for the duration of the request only, to return the EU AI Act classification. Not stored, not logged, not used for training." |
| 19 | CCPA business? | **No.** |
| 20 | CCPA service provider? | **Yes.** Same data and purpose as 18. |
| 21 | Data Processing Agreement? | **No** (free app; processing terms are in the privacy policy). |
| 22 | Transfers EEA residents' data outside the EEA? | **No.** Processing runs in Frankfurt. Vercel is a US company; its DPA includes the EU Standard Contractual Clauses and the EU-US Data Privacy Framework. |
| 23 | Transfer mechanism | Vercel DPA: EU Standard Contractual Clauses; EU-US Data Privacy Framework. |

### Security

| # | Question | Answer |
| --- | --- | --- |
| 25 | Security contact email | peulapeulapeula@gmail.com (must also have an account on ecosystem.atlassian.net) |
| 26 | Security policy link | https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/docs/SECURITY.md |
| 27 | CAIQ Lite completed? | **No.** |
| 29 | Justification for requested scopes | Paste the section "Scope justifications" below. |
| 30 | Compliance certifications | **No.** |
| 31 | Privacy policy | https://github.com/maxprojects08-sys/actpath-forge/blob/main/forge/docs/PRIVACY.md |

## Scope justifications

Paste as one block (about 3,000 characters). Each line is one scope or one group that serves one feature.

```text
ActPath classifies an AI system described in a Jira work item or Confluence page under the EU AI Act. Every Jira, Confluence and Teamwork Graph call a person starts runs as that person (asUser), so the app only sees and changes what they can. Only the edit triggers, the workflow validator and the byline label run as the app, on items that already carry a saved result.

read:jira-work - read the summary and description of the work item the user opens the "EU AI Act check" panel on (or asks the Rovo agent about), and run JQL to list work items that already carry a saved result for the AI Act register page.
write:jira-work - only when the user clicks Save (or asks the agent to save): write the result as an issue property (searchable with JQL), one aiact-* label and one comment with the duties and articles; record a human review on the work item; only when the user clicks Create plan: one sub-task per duty. When an item that already carries a saved result is edited, the edit trigger updates only that property (stale flag and re-check).
read:page:confluence - read the title and body of the page the user opens the byline check on.
write:page:confluence - only on Save: store the result as a content property on that page so it can be found with CQL; only when the user clicks Create system dossier: create or update one Annex IV dossier child page. The edit trigger updates only that property when a saved page changes.
read:confluence-content.summary - receive page-edit events (avi:confluence:updated:page) so a saved page is re-checked when it changes.
read:label:confluence, write:label:confluence - read and replace the page's single aiact-* label on Save.
search:confluence - CQL search for pages that carry a saved result, for the AI Act register (read-only; this endpoint has no granular scope).
read:graph:issue:jira, read:graph:issue-comment:jira, read:graph:goal:atlassian, read:graph:pull-request:external, read:graph:repository:external, read:graph:page:confluence - optional "check with context": read the parent, linked work items, recent comments, goals, pull requests and linked page titles of ONE work item through Teamwork Graph, so a story that never says "hiring" is still recognised as part of a hiring system. Teamwork Graph returns nothing for an object type without its scope, so each hop needs its own read scope. Nothing is written with these scopes.
read:object:jira, write:object:jira, delete:object:jira - the app's Teamwork Graph connector: a project admin can publish one finding per work item (verdict, duties, articles, no description text) so it is findable in Atlassian search and Rovo, and withdraw it again.
storage:app - Forge storage for a 6-hour cache of classification answers (keyed by a hash, no source text), a hash-chained decision log per item (times, actions, verdicts, fingerprints; no names or text), review settings, the connector's connection ids, and an evidence CSV a user exports, kept 10 minutes.

There are no admin, user-management, account or manage:* scopes.
```

## Remote hosts (egress) and data sent

```text
One host: https://actpath-forge-api.vercel.app (declared in manifest.yml, permissions.external.fetch.backend, inScopeEUD: true).
Sent: the text being classified (work item summary and description or page title and body, capped at 10,000 characters, with user mentions, e-mail addresses, links and account ids replaced) and the user's answers to ActPath's follow-up questions. The same request is sent when an item that already carries a saved result is edited, to re-check its new text. Not added by ActPath: names, site URL, work item keys, tokens. Names written in the text itself are sent with it.
Why: the EU AI Act legal graph and rule engine (Python) run on this backend in Frankfurt (Vercel region fra1). It returns the risk class, duties, dates and article citations. It stores nothing, logs no request bodies and calls no third party.
```

## Forge app security questionnaire

| # | Question | Answer | Why |
| --- | --- | --- | --- |
| 1 | Authentication / authorization in the app | Yes | All product calls use `asUser()`; publishing to Teamwork Graph checks `ADMINISTER_PROJECTS` with Jira `mypermissions` first. |
| 2 | Does your app use Forge remote? | **No** | The backend is called with `fetch` through Forge egress (`external.fetch.backend`), not a `remotes` module. So 2a/2b (FIT validation) do not apply. |
| 3 | Before `asApp()` for actions needing user permissions, do you check them? | **Yes / Not applicable** | `asApp()` is never used for an action a user starts. It is used where no user is present or for a read-only label: the Confluence byline reads the saved label of the page the viewer already has open; the Jira workflow validator reads the saved result and review of the work item being transitioned; the edit triggers (`ignoreSelf`) re-check a work item or page that already carries a saved result and update only ActPath's own property on it. |
| 4 | Rovo actions treat inputs as untrusted? | Yes | Inputs are validated (role enum, risk labels from a fixed list, size caps, `extra = "forbid"` in the backend); Jira/Confluence paths use Forge's `route` template; the publish action re-reads and re-classifies server-side and requires project admin. |
| 6 | Does your Forge app egress data to external hosts? | **Yes** | One host, above. |
| 6a | Egress domains include `*.com` or `*`? | **No** | One exact host. |
| 6b | All communication with the remote host over TLS 1.2+? | **Yes** | HTTPS only; Vercel serves TLS 1.2/1.3 and HSTS (max-age 2 years, includeSubDomains, preload). |
| 6c | Do you renew the egress domain and certificate? | Yes | `*.vercel.app` domain and certificates are managed and auto-renewed by Vercel. |
| 6d | Customer data at rest on the remote host protected? | Not applicable | The backend stores no customer data. |
| 10 | Third-party dependencies checked with automated tools and kept up to date? | **Yes** | `npm ci` from a lockfile, `npm audit`, `pip-audit` (clean), CI on every push; Forge SDKs on their latest release. |
| 11 | Does the app collect Atlassian credentials (passwords, API tokens)? | **No** | |
| 13 | Secrets in plain text in URLs, source code or repositories? | **No** | The app holds no secrets. |

## Things a reviewer may ask, and the answer

- **"Your backend endpoint is unauthenticated."** It is a stateless legal calculator: it receives only the text to
  classify, holds no customer data, no keys and no state, so there is nothing to authorize against. Requests are
  size-capped (64 KB) and rate-limited per client. A shared key (encrypted Forge variable `ACTPATH_API_KEY`, checked
  on `/api/forge/*` with a constant-time compare) is already built and can be switched on without a code change
  (`forge/RUNBOOK.md`); it is off so that anyone can test the endpoint.
- **"Not Runs on Atlassian."** Correct and disclosed: the legal engine runs in the EU on Vercel.

## For the next twin version — Marketplace edition (ActPath EU AI Act)

**Not the submitted version.** The answers above remain the record of the currently submitted listing version.
The following replacements are for the next Marketplace twin version only, after the local-engine and export
changes are reviewed, deployed and verified. Do not copy these answers into the currently submitted version.

| Question / section | Answer for the next twin version |
| --- | --- |
| Store End-User Data outside Atlassian products and services (excluding logs)? | **No.** Saved results and Forge storage remain in Atlassian. The user may save their explicitly requested CSV locally. |
| Process End-User Data outside Atlassian or the end-user's browser (excluding logs)? | **No.** Work item/page text, linked context and answers are processed inside the Forge function by the bundled Python rule engine and Relate WebAssembly legal graph. No remote classifier or external runtime fetch. |
| Remote hosts / egress domains and data sent | **None at runtime.** The twin manifest overlay removes external fetch. Dependencies are downloaded and verified at build time; these downloads involve no End-User Data. |
| Remote REST APIs / web trigger | **No.** The twin has no evidence web trigger or remote API for customer data; the user-requested CSV is returned through a Forge resolver directly to the signed-in user's browser, without a download token. |
| Forge remote / external host communication | **No.** No Forge remote or external runtime host; external-host TLS, domain renewal and remote data-at-rest questions are not applicable to the twin. |
| Privacy-enhancing technologies | **Yes.** Processing and storage stay in Atlassian, with request minimisation, user permission checks, hashed cache keys and no external customer-data transfer. |

The judged/demo app remains on the existing EU Vercel backend (Frankfurt, `fra1`) with its current manifest
and answers. See [privacy](../docs/PRIVACY.md), [security](../docs/SECURITY.md) and
[architecture](../docs/ARCHITECTURE.md) for the separated editions and [design](../docs/RUNS-ON-ATLASSIAN.md)
for release gates.

The Marketplace edition is **built to qualify for Runs on Atlassian; eligibility is confirmed by `forge eligibility`
after deploy**. Do not claim a badge until the maintainer has confirmed eligibility for the deployed twin.
