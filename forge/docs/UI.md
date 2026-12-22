# ActPath panels: UI notes

The Jira issue panel and the Confluence page panel share one set of UI Kit components in
`src/frontend/components/`, so a verdict looks and reads the same in both products.

## What a verdict looks like

The panel answers one question per screen part, from top to bottom:

1. **What is it?** The header (`VerdictHeader.jsx`) is the biggest thing in the panel, on a surface in the colour of
   the risk: the risk level in large words next to its icon, the legal label with its hedging ("Potential high-risk AI
   system, Article 6(2) and Annex III"), one sentence of meaning and one "Because the text says …" line with the words
   that led to it. When those words are only in linked work, the line says "Because linked work says …".
2. **What are the key facts?** Up to four tiles from `verdictFacts(result, today)` in `model.js`: the role, the number
   of duties and how many apply now, the next date with the days left, and the maximum fine. A fact without data has
   no tile. A banned practice shows only the role and the fine under a red "Stop before anyone uses this in the EU" bar;
   outside the AI Act there are no tiles. Four tiles are four in a row or two and two, never three and one.
3. **Is it on record?** One line in the header: when the result was saved, or what is saved when this check has another
   level, role or number of duties, and whether a person has reviewed it. While a review is waiting, "Open review" next
   to it opens the Review tab, so the gate's "click Mark reviewed" is one click away.
4. **What can I do now?** One row of actions with one primary button: save, plan the duties (Jira), "Ask Rovo", "Check
   again".
5. **How did it get there, and what now?** The features in `src/frontend/features/`: "Route through the AI Act", which
   draws the words of the item through the Act's questions to the article that decides; "Find a version you can ship"
   under a possibly prohibited or high-risk verdict; and on a work item with linked work "What the Teamwork Graph changed".
6. **Tabs** for the rest. Jira: To do, Why, Review, Linked work. Confluence: To do, Why, Documents, Log.
7. A quiet footer, outside the tabs: the disclaimer, what was re-checked, and what leaves Atlassian.

<img src="screenshots/find-a-version.png" width="760" alt="Two views of the panel for one ticket. Left: the ticket as written is possibly prohibited, and the word stressed leads to Article 5. Right: the version Ask people how it went is minimal risk with one duty. The old text is struck out and the new text is beside it.">

| Tab | What it holds |
| --- | --- |
| To do | the duties, grouped by the date they apply, one line each with its article; a click opens the plain-language details and the related ISO/IEC 42001 and GDPR references. The first two duties in force are open. A long group shows five and "Show all N". Jira adds "Check on another date". |
| Why | the steps that led to the verdict with the text's words next to the law's, the Article 6(3) guide, what ActPath read, the maximum fine in full (with the lower cap for smaller companies) and every legal source |
| Review (Jira) | the human review, the decision log and the serious-incident clock. The label carries a count while a review is waiting. |
| Linked work (Jira) | what ActPath read from Teamwork Graph and "Publish to Teamwork Graph". The label carries the number of sources used. |
| Documents (Confluence) | the system dossier, the EU database registration draft and the FRIA draft |
| Log (Confluence) | the decision log |

**A closed tab makes no call.** In UI Kit `Tabs` is a host element: the components of every panel are built at once and
only their drawing waits for the click. `PanelTabs.jsx` therefore builds a tab marked `lazy` the first time it is opened.
`test/panel-layout.test.js` checks this with a test double that builds every tab, as the app does.

## States

Every panel is in exactly one state, decided by `viewState()` in `components/model.js`:

| State | When | What the user sees |
| --- | --- | --- |
| loading | the check is running | the saved verdict at once when there is one, marked with its date, and "Checking the work item as it is now"; otherwise a labelled spinner and placeholders, so the layout does not jump |
| question | a decisive fact is missing | one question and large, equal choices with what each one means; none looks like the right one. "Show what ActPath read so far" is closed. The answer is resent with every later check, and the answers of a saved result are used again for the same text (once, with "Change answers" next to them) |
| result | a verdict was reached | the header, one row of actions, tabs and the footer described above. "Check again" keeps the result and the open tab on screen until the new answer is there |
| no-verdict | classified, but no AI system found | a short explanation and "Check again" |
| empty | the page or work item has no description (code `empty_input`) | guidance on what to write, not an error |
| not-ai | the text mentions no AI or automated system (code `no_ai_described`) | "No AI system described" and "Check anyway", which resends with `force: true` for the rest of the session |
| error | the API or Forge failed | what happened, and "Try again" when retrying can help; a saved verdict stays above it |

A saved result of a text that was edited since is history: its verdict is not shown as the answer and its answers are
not used again.

Banners above a question or result: a warning when the text does not look like English (notice `non_english`, from
`src/screening.js`; the text is still checked; texts of 6 to 11 words count as non-English only when they have no
common English word and at least two common Catalan, Spanish, French, German, Italian, Portuguese or Dutch ones), a
"Check what this text says the AI really does" warning when the text says the AI is not used, was removed or turned
down, is hypothetical or a joke, or quotes the law, a customer or a vendor (notice `not_real_use`; the classifier can
read a named practice as real, so "the emotion recognition feature was removed" could otherwise show as prohibited
with no hint; the Rovo and MCP actions get the same notice with `realUseNote`). The screening heuristics run only for the
panels; the Rovo and MCP actions send the text as given. A PROHIBITED or POSSIBLY PROHIBITED verdict has a red bar across
its header instead of a banner, and its sentence is as hedged as the verdict ("may be banned", "narrow exceptions").

## Citations

- Each duty shows its exact article as a link to the official consolidated text on EUR-Lex, opening in a new tab.
- "Legal sources" in the Why tab lists every article behind the verdict and the duties, deduplicated.
- "How we got this verdict" starts with the words behind the verdict and puts the official text under them, word for
  word, for the Annex III points, the Article 5 practices and the Article 50 duties. The texts come from
  `data/ai_act.json` (`scripts/export-article-quotes.mjs` writes `src/legal/article-quotes.js`; a test compares them).
  Other provisions get a link and no quote.
- Only articles and annexes of Regulation (EU) 2024/1689 are linked. Citations of other acts (for example the
  Digital Omnibus, Regulation (EU) 2026/1744) are shown as text, so a link never points at the wrong law.

## Accessibility

- The risk level is always written as text in the badge; colour is never the only signal. Each label has a
  plain-language sentence saying what it means.
- Headings set an explicit level (`h1` panel title, `h2` verdict, `h3` sections, `h4` date groups) for
  screen-reader navigation; tests fail if a heading has no level.
- Answers are real buttons, so they work with a keyboard and are announced by screen readers. A duty is a button that
  says "Show details:" or "Hide details:" before its title, because UI Kit takes no `aria-expanded`.
- The number on a tab is part of its name, and what waits there is also said in words in the header ("Needs human review").
- The loading spinner carries a label, which screen readers announce.
- Dates use one fixed format ("2 Dec 2027") and relative time ("in 353 days").

## Checks

- `npm test` runs the model unit tests and renders the real panel code against API answers recorded from
  `/api/forge/classify` (`test/fixtures/`), with UI Kit swapped for host elements.
- `npm run check:ui` type-checks every component against `@forge/react`'s own prop types, so an invalid
  prop or a component UI Kit does not export fails before deploy.

## Preview without a site

`npm run preview` writes the screens of the app in every state to `preview/out/`, one page per state. They are the app's
own components with recorded engine answers and a mock bridge, so Save, Mark reviewed and the tabs work. The preview draws
UI Kit with its own HTML stand-in and Atlassian's design tokens (`preview/forge-react-html.jsx`). It is close to UI Kit, but
it is not Jira. `npm run test:ui` opens every state in Chromium and checks it with axe and by keyboard.

The pictures in [`screenshots/`](screenshots/README.md) show some of these states drawn with Atlassian's own Atlaskit
components instead.

## Writing results back

- **Save to work item / Save to page** is the primary button right under the verdict. The resolver re-runs the check on the
  server before saving, so what is stored is what the legal graph says now. The confirmation says exactly what
  was written (risk level, `aiact-*` label) and the query to find it again.
- In Confluence the saved verdict also shows in the page byline ("AI Act: High-risk") on every view, and the
  content property `actpath_classification` is indexed for CQL: `actpathRisk = "HIGH-RISK"`.
- **Edited since saved.** Each saved result keeps a SHA-256 fingerprint of the text it was for (never the text).
  When someone edits the summary, description or page, an edit trigger (`avi:jira:updated:issue`,
  `avi:confluence:updated:page`) marks the result stale and re-checks the new text with the facts already
  confirmed (role, Annex III points, answers). The recorded verdict and label stay as they were: the app never
  rewrites a decision on its own. The panel opens with a warning ("This work item changed after the result was
  saved", plus what the re-check says if it differs), the register shows an "Edited since" tag, and
  `aiActFreshness = "stale"` (JQL) or `actpathFreshness = "stale"` (CQL) finds them all. Saving again clears it;
  editing back to the saved text clears it too. Editorial edits do not count: each result and review also keeps a looser fingerprint
  (`textKey`: case, punctuation and spacing ignored, every word and number kept), so fixing "Ranks CVs." to
  "ranks CVs" keeps the result and its review, while changing a word or a number does not. When the re-check of an
  edited text gives the same verdict, the warning says so ("gives the same verdict"), and saving again records it. The
  panel also compares fingerprints when it opens, so the warning shows even before the trigger has run. The trigger
  re-check reads the item's own text only (Teamwork Graph needs a user), so the panel's own check stays the reference.
- **Decision log with Verify.** Every save, edit after a save and review adds an entry to a hash-chained log in
  Forge app storage (time, action, verdict, text fingerprint, previous hash; no names). People cannot write app
  storage through Jira or Confluence, while the saved issue property and label can be edited by anyone with edit
  rights. "Verify decision log" in the panel recomputes the chain (an entry changed, removed or reordered shows as
  "The decision log has been altered") and compares the newest save with what is saved on the item now (a property
  edited through the REST API shows as "The saved result does not match the decision log"). Who did each step is
  in Jira's and Confluence's own history: the save comment and the edit history.
- **Create system dossier** (Confluence page panel) writes a draft of the Annex IV technical documentation
  (Article 11(1)) as a child page. Every Annex IV point is quoted word for word from the legal graph
  (`scripts/export_annex_iv.py`, checked in the Python tests). ActPath fills in only what it knows: the
  classification, the duties whose article a point cites, and the source page. Every other point is marked
  **To complete**. The page carries a SHA-256 fingerprint of the page text, answers, result and law version,
  so a team can tell when the draft no longer matches. Generating again updates the same page.

## AI Act register (Jira and Confluence global pages)

One page lists every AI system the teams have checked, across Jira work items and Confluence pages.

<img src="screenshots/register.png" width="760" alt="The register: the X-ray and the quiz on top, then five figures, the share of each risk level, a search, the export button and the table of AI systems">

From top to bottom:

1. **X-ray my backlog** (Jira) finds AI systems nobody has checked. **Beat the law** is a quiz with five cases from the
   Commission's guidelines.
2. **Start here** makes sample work items, while no work item has a saved result.
3. **Figures** that filter the list: systems checked, those that need action now, high-risk, the next duties and the
   reviews that are missing.
4. **AI systems**: the share of each risk level, a search by name, the two exports and one table, most serious first. A row
   says when the text was edited since, what the re-check says, and whether a review is missing or out of date.
5. **The JQL and CQL behind the list**, with a link to each search.
6. **Tabs**: What changes and when, Not checked yet (Confluence), Review rules, How accurate is it?, Sample data (Jira).

The page reads up to 50 work items and 25 pages. When there are more it says so, and choosing a risk level reads that level
from the start. If one product is not available, a note says so and the other still loads.

**Export evidence (CSV)** puts the systems the page read (with the chosen risk level) into one file: source, key or page id,
name, link, risk level, verdict, role, Annex III points, articles, number of duties, next date, checked on, edited since,
what the re-check of the new text says, the human review (its state, the day, whether the reviewer was independent; never
who), the text fingerprint and the decision-log check. The file is built as the current user, so it lists only what they can
see. It is kept in app storage under a random 48-character token for 10 minutes and served by a web trigger as a download.
Cells that a spreadsheet would run as a formula are prefixed with `'`. The last column holds each item's full decision log
as JSON (no names), so `node scripts/verify-evidence.mjs <file>.csv` can re-check the chain without Jira or the app.

**Audit binder (PDF)** is the same evidence as a document: a cover with every system and its risk, one section per system
with its verdict, dated duties, review and compliance plan, and the CSV attached inside. The person chooses the whole
register, one risk level or one system. It reads all pages of the list, not only the first.

<img src="screenshots/audit-binder.png" width="760" alt="Two pages of an audit binder: the cover with five systems, and the section of a high-risk system with its duties by date">

**Law timeline** (the tab "What changes and when") shows how the duties of the saved systems grow on each date of the AI
Act. Choosing a date shows the systems and the duties that apply on that day, and the next change with its countdown. The
dates come from each saved result.

The saved issue property holds the review state for JQL as `aiActReview` (`current`, `stale`, `needed`, `not-required`):
`aiActRisk = "HIGH-RISK" AND aiActReview != "current"`.

## Error messages

Every failure names what broke and what to do. The UI resolvers return `{ ok: false, error, code, retryable }`
(the Rovo/MCP actions keep `{ status: 'error', error }`). The panel picks its title from `code` and only shows
"Try again" when retrying can help.

| Code | When | Title | Retry |
| --- | --- | --- | --- |
| `api_not_found` | ActPath API answers 404 (e.g. while redeploying) | The ActPath service is unavailable | yes |
| `api_server` | ActPath API 5xx or 429 | The ActPath service had a problem | yes |
| `api_timeout` | No answer within 12 s (one automatic retry first) | The ActPath service is taking too long | yes |
| `api_network` | Forge cannot connect (egress, DNS) | Forge could not reach the ActPath service | yes |
| `api_auth` | ActPath API 401/403 | The ActPath service refused the request | no |
| `api_rejected` | Other ActPath 4xx, with the API's own message | The ActPath service could not use this text | no |
| `not_found` / `forbidden` | Jira or Confluence 404 / 401/403 | Not found, or no permission / You do not have permission | no |
| `forge_timeout` | `invoke()` rejected: Forge stopped the function at 25 s | The check took too long | yes |
| `forge_auth` | `invoke()` rejected: the user has not granted access | Access needs your approval | yes |
| `forge_error` | Any other rejected `invoke()` | The panel could not run the check | yes |

An empty page or work item is not an error: it shows the empty state that explains what to write.

## Themes and dark mode

UI Kit renders with Atlassian design tokens, and the panels use only tokens (`color.text.subtle`,
`color.background.information`, `radius.medium`, `space.*`) and UI Kit appearances. There are no hex colours, so
the panels follow the user's light, dark or high-contrast theme in Jira and Confluence with no extra code. Risk is
always a text label in the lozenge, never colour alone, and green is only used for minimal / not high-risk.

## Accessibility checklist (audited 14 Dec 2026)

- One `h1` per panel, `h2`/`h3` below it; every action is a real button or link (keyboard reachable, with visible focus from ADS).
- Errors are `SectionMessage`s (announced) with a title that names the failure and, only when it can help, a retry action.
- Loading has a labelled spinner, and after 6 s a line explaining that the service may be starting.
- Every button in the panels is at least 24 px high; the choices of a question and the titles of the duties are wide targets.
- The register search field has a visible label tied to it with `labelFor`/`id`; tables have captions and sortable headers.
- External links (EUR-Lex, product search) open in a new tab and say where they go.
- Register (rechecked 14 Dec): the count tiles are bold text, not headings, so heading navigation lists only the
  sections; the selected risk filter is also said in words ("Showing High-risk only"), not by button colour alone.
- Known UI Kit limits: `Button` takes no ARIA props, so the "Show the phrases" toggle says its state in its label
  ("Show…"/"Hide…") instead of `aria-expanded`.

## Performance

- One classify call per distinct question: results are cached for 6 hours in app storage under a SHA-256 of the
  request (no page text is stored). Saving after a check reuses it; "Check again" bypasses it (`fresh: true`).
- `warmUp` pings `/api/health` while the panel loads, so a cold serverless start overlaps with reading the page. A service
  that just started prepares its first check after it answers that call.
- Timeouts: 12 s first try plus one retry of up to 10 s for timeouts, network errors and 5xx. In a panel both end 23.5 s after
  the call started, so the answer or the error arrives before Forge's 25 s resolver limit.
- One Teamwork Graph read per panel load: the main check returns the context it read (summary, sources, refs),
  and the "Linked work" tab shows that instead of reading the graph again. When the check could not read it, the tab
  asks once, when it is opened.
- The review, the incident clock and the decision log are read when their tab is opened. The count on the Review tab
  comes from the saved result (`reviewState`), which the panel reads anyway.
- A saved verdict needs only the saved property, so it is on screen before the check of the current text is done. When
  that check needs an answer the saved result already has, the panel sends it: one more check, and nobody is asked twice.
- Measured on production, 14 Dec 2026: warm `/api/forge/classify` about 0.8 s on the server (1.0–1.2 s from the
  US east coast, fra1 backend), cold start about 3.5 s; in Jira the panel frame appears about 5 s after the page
  starts loading (Jira's own work), and the verdict about 2.7 s after that. Since then the computing behind one check
  went from about 550 ms to 58 ms, the median of the same 50 texts on one machine (#190). `node scripts/healthcheck.mjs`
  in `forge/` shows how long one check takes now. How many calls a panel makes today is in [PERFORMANCE.md](PERFORMANCE.md).
