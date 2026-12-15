# ActPath panels: UI notes

The Jira issue panel and the Confluence page panel share one set of UI Kit components in
`src/frontend/components/`, so a verdict looks and reads the same in both products.

## States

Every panel is in exactly one state, decided by `viewState()` in `components/model.js`:

| State | When | What the user sees |
| --- | --- | --- |
| loading | the check is running | labelled spinner and placeholder bars, so the layout does not jump |
| question | a decisive fact is missing | one question, each answer a button; the answer is resent with every later check |
| result | a verdict was reached | risk badge, next date, duties grouped by date, legal sources, what was read, provenance |
| no-verdict | classified, but no AI system found | a short explanation and "Check again" |
| empty | the page or work item has no description (code `empty_input`) | guidance on what to write, not an error |
| not-ai | the text mentions no AI or automated system (code `no_ai_described`) | "No AI system described" and "Check anyway", which resends with `force: true` for the rest of the session |
| error | the API or Forge failed | what happened, and "Try again" when retrying can help |

Banners above a question or result: a warning when the text does not look like English (notice `non_english`, from
`src/screening.js`; the text is still checked; texts of 6 to 11 words count as non-English only when they have no
common English word and at least two common Catalan, Spanish, French, German, Italian, Portuguese or Dutch ones), a
"Check what this text says the AI really does" warning when the text says the AI is not used, was removed or turned
down, is hypothetical or a joke, or quotes the law, a customer or a vendor (notice `not_real_use`; the classifier can
read a named practice as real, so "the emotion recognition feature was removed" could otherwise show as prohibited
with no hint; the Rovo and MCP actions get the same notice with `realUseNote`), and for PROHIBITED or POSSIBLY PROHIBITED verdicts a red Article 5
warning that the Article 5 restriction depends on the cited provision and applicable version of the law. The screening heuristics run only for the panels;
the Rovo and MCP actions send the text as given.

## Citations

- Each duty shows its exact article as a link to the official consolidated text on EUR-Lex, opening in a new tab.
- "Legal sources" lists every article behind the verdict and the duties, deduplicated.
- Only articles and annexes of Regulation (EU) 2024/1689 are linked. Citations of other acts (for example the
  Digital Omnibus, Regulation (EU) 2026/1744) are shown as text, so a link never points at the wrong law.

## Accessibility

- The risk level is always written as text in the badge; colour is never the only signal. Each label has a
  plain-language sentence saying what it means.
- Headings set an explicit level (`h1` panel title, `h2` verdict, `h3` sections, `h4` date groups) for
  screen-reader navigation; tests fail if a heading has no level.
- Answers are real buttons, so they work with a keyboard and are announced by screen readers.
- The loading spinner carries a label, which screen readers announce.
- Dates use one fixed format ("2 Dec 2027") and relative time ("in 353 days").

## Checks

- `npm test` runs the model unit tests and renders the real panel code against API answers recorded from
  `/api/forge/classify` (`test/fixtures/`), with UI Kit swapped for host elements.
- `npm run check:ui` type-checks every component against `@forge/react`'s own prop types, so an invalid
  prop or a component UI Kit does not export fails before deploy.

## Preview without a site

`npm run preview` renders every panel state with the real components to `preview/out/*.html`, using an
HTML stand-in for UI Kit styled like the Atlassian Design System. It is for design review before a deploy is
possible; it approximates UI Kit and is not a substitute for screenshots from a real site.

## Writing results back

- **Save to work item / Save to page** sits right under the verdict. The resolver re-runs the check on the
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
  edited text gives the same verdict, the warning says so ("gives the same verdict"), and saving again records it. The panel also compares fingerprints when it opens, so the warning
  shows even before the trigger has run. The trigger re-check reads the item's own text only (Teamwork Graph needs
  a user), so the panel's own check stays the reference.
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

## AI Act register (Jira global page)

One list of every AI system the teams have checked, across Jira work items and Confluence pages: totals per
risk level, a filter, tables sorted most serious first and then by the nearest date, and the JQL/CQL behind
each list. If one product is not available, its section shows a warning and the other still loads.

**Export evidence (CSV)** puts the register (with the current risk filter) into one file: source, key or page id,
name, link, risk level, verdict, role, Annex III points, articles, number of duties, next date, checked on, edited
since saved, what the re-check of the new text says, the human review (Reviewed / Out of date / Not reviewed, the day,
whether the reviewer was independent; never who), the text fingerprint and the decision-log check (entries,
Verified / Saved result differs from the log / Log altered, latest hash). The file is built as the current user, so
it lists only what they can see. It is kept in app storage under a random 48-character token for 10 minutes and
served by a web trigger as a download (`Content-Disposition: attachment`). Cells that a spreadsheet would run as a
formula are prefixed with `'`. The last column holds each item's full decision log as JSON (anchor and entries, no
names), so `node scripts/verify-evidence.mjs <file>.csv` can re-check the chain without Jira or the app.

The register also tags HIGH-RISK and PROHIBITED rows with their human review state (Needs review, Reviewed, Review out
of date), and the saved issue property indexes it for JQL as `aiActReview` (`current`, `stale`, `needed`,
`not-required`): `aiActRisk = "HIGH-RISK" AND aiActReview != "current"`.

The **Law timeline** lists every date on which the saved systems' duties apply, with the systems and the number
of duties that start that day. **Show the register as of** picks a day and recounts the systems and duties that
apply then, and the next change with its countdown. The dates come from each saved result (`dutyDates`).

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
- The register search field has a visible label tied to it with `labelFor`/`id`; tables have captions and sortable headers.
- External links (EUR-Lex, product search) open in a new tab and say where they go.
- Register (rechecked 14 Dec): the count tiles are bold text, not headings, so heading navigation lists only the
  sections; the selected risk filter is also said in words ("Showing High-risk only"), not by button colour alone.
- Known UI Kit limits: `Button` takes no ARIA props, so the "Show the phrases" toggle says its state in its label
  ("Show…"/"Hide…") instead of `aria-expanded`.

## Performance

- One classify call per distinct question: results are cached for 6 hours in app storage under a SHA-256 of the
  request (no page text is stored). Saving after a check reuses it; "Check again" bypasses it (`fresh: true`).
- `warmUp` pings `/api/health` while the panel loads, so a cold serverless start overlaps with reading the page.
- Timeouts: 12 s first try plus one 10 s retry for timeouts, network errors and 5xx, inside Forge's 25 s resolver limit.
- One Teamwork Graph read per panel load: the main check returns the context it read (summary, sources, refs),
  and the graph strip shows that instead of reading the graph again. The strip still reads it itself when the
  check could not.
- Measured on production, 14 Dec 2026: warm `/api/forge/classify` about 0.8 s on the server (1.0–1.2 s from the
  US east coast, fra1 backend), cold start about 3.5 s; in Jira the panel frame appears about 5 s after the page
  starts loading (Jira's own work), and the verdict about 2.7 s after that. Before this change the panel made four
  resolver calls on load, two of them reading the graph (1.7 s and 1.3 s, in parallel); now three.
