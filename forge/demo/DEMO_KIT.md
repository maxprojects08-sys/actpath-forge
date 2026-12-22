# Demo data kit for the video

Everything the video needs on the demo site `one-atlas-swun.atlassian.net`: which work item or page each scene uses,
the exact text to paste, and the result to expect. The click order and voiceover are in the recording route
(`codegeist/video/recording-route.md` in the project files). Expected results were checked on 14 Dec 2026 against
the production backend (`https://actpath-forge-api.vercel.app`) and the production install.

## Before every take

```bash
cd forge
node scripts/reset-demo.mjs --site one-atlas-swun.atlassian.net                          # dry run (also lists QA leftovers and checks accessible drafts)
node scripts/reset-demo.mjs --site one-atlas-swun.atlassian.net --send --delete-takes    # reset
```

It removes what earlier takes saved (ActPath property, `aiact-*` label, ActPath comment) from the items and pages
below, deletes work items made in the Create scene, and checks that the three items that must stay saved still are.
It prints only keys and labels, never the token. Jira search needs a few seconds to see a new work item, so if you
created one just before, run it twice. Then warm the backend: open the EU AI Act check on PLAT-33513 once.

The reset cannot clear ActPath's own decision log. A work item whose saved HIGH-RISK or PROHIBITED result was removed
stays blocked by the workflow gate until the result is saved again.

Starting state (checked 14 Dec): nothing saved except PLAT-33515 and pages 4063233 and 4161537 (all HIGH-RISK), so
the JQL `aiActRisk = "HIGH-RISK"` returns 1 work item and the CQL `actpathRisk = "HIGH-RISK"` returns 2 pages.

## Scenes

| Scene | Where | Text on the item (already there unless it says paste) | Expected result |
|---|---|---|---|
| 2-3 Jira panel | [PLAT-33512](https://one-atlas-swun.atlassian.net/browse/PLAT-33512) "AI ranking of job applicants" | "Our recruiting team wants to use an AI model from a vendor that ranks incoming job applications and shortlists the top candidates for interviews. Recruiters would only read the shortlisted CVs. We would use it in our offices in Spain and Germany." | HIGH-RISK, Annex III 4(a), role deployer, 8 duties: Article 4(1) in force now; Article 26(1), (2), (4), (5), (6), (11) and Article 86(1) (right to an explanation) from 2 Dec 2027. No question. |
| 4 Save and JQL | PLAT-33512, then [JQL tab](https://one-atlas-swun.atlassian.net/issues/?jql=aiActRisk%20%3D%20%22HIGH-RISK%22) | none | "Saved", label `aiact-high-risk`, a comment starting "EU AI Act check (ActPath): HIGH-RISK". JQL now lists PLAT-33512 and PLAT-33515. |
| 5 Ask, don't guess | **+ Create** in project PLAT, type Story. Paste summary "Customer support chatbot" and the description below | "Customer support chatbot on our website that answers customer questions about orders and returns. It talks directly to customers." | Question "Did you build or provide the AI, or do you use an AI built by someone else?" with three buttons. **We build it, or have it built, under our name** gives TRANSPARENCY, role provider, 2 duties: Article 4(1) and Article 50(1). Do not add "we build" to the text, or the question disappears. |
| 6 Confluence | [Agent wellbeing monitor](https://one-atlas-swun.atlassian.net/wiki/spaces/ENGS/pages/4128769) (page 4128769), byline **EU AI Act check** | Page as seeded (voice emotion detection of call-centre employees) | "Possibly prohibited" badge and the hedged Article 5 banner ("Stop before anyone uses this in the EU"), no question. Save to page adds label `aiact-prohibited` and the byline shows the verdict. |
| 7 Teamwork Graph | [PLAT-33511](https://one-atlas-swun.atlassian.net/browse/PLAT-33511) "Train the scoring model for the new ranking service", under epic PLAT-33510 "Hiring assistant", with the comment "HR makes the final decision on every candidate." and the linked page "Candidate ranking model spec" | "Train and evaluate the scoring model, then expose it behind the ranking service API." | The panel reads the epic, comment and page through Teamwork Graph and shows HIGH-RISK, 4(a), provider directly, and the **Linked work** tab lists what it used ("The verdict above already includes this context."). If the graph is incomplete, that tab names the unavailable sources and offers **Check again for context**. Answering a role question uses the context already shown; an explicit recheck reads the graph again. |
| 8-9 Rovo agent | PLAT-33511, **Agents** > type "ActPath" > ActPath EU AI Act | No question needed: the agent starts a session on the work item and answers under **Agent sessions** in about 15 s (rehearsed 14 Dec). Follow-up in the session or in Ask Rovo: "What changes if we buy this model instead of building it?" | HIGH-RISK under Annex III 4(a) for a provider, naming PLAT-33510, the comment and the "Candidate ranking model spec" page; then duties removed and added. |
| 7b Review gate | [PLAT-33515](https://one-atlas-swun.atlassian.net/browse/PLAT-33515) (saved HIGH-RISK, reporter = the demo account). Change status to **Done** | none | Jira shows "Transition failed" with "EU AI Act: PLAT-33515 is HIGH-RISK ... Someone other than its reporter must review it first". The panel shows **Needs human review**, and **Open review** explains separation of duties. Optional: in **Jira settings > Apps > ActPath settings** turn off **Independent reviewer** and, in the table, **Compliance plan** for High-risk, choose **Save settings**, open the **Review** tab on PLAT-33515, click **Mark reviewed**, then Done passes. With the plan requirement on, Done stays blocked after the review until the plan exists and its Article 4 sub-task is done or waived. After the take: move it back to To Do, turn both settings on again, and run the reset (it clears the review). |
| Register (optional) | Jira: Apps > AI Act register. Confluence: Apps > AI Act register | none | Jira section lists every saved work item; Confluence section lists 4063233 and 4161537 (plus 4128769 after scene 6). |

## Rehearsal timings (14 Dec, production)

| Scene | Time to result |
|---|---|
| 2-3 PLAT-33512 panel | Loads with the page (cached for 6 h after a check, so it can appear at once) |
| 4 Save to work item | About 2 s; F5 to see the label and comment; JQL lists it at once (click **JQL** to show the query text) |
| 5 New chatbot story | Question in about 5 s, TRANSPARENCY about 3 s after the answer |
| 6 Agent wellbeing monitor | About 4 s once the page has loaded; Save to page about 3 s |
| 7 PLAT-33511 with Teamwork Graph | High-risk with context within 8 s |
| 8 Agent session | About 15 s |
| 7b Gate blocks Done | At once; Mark reviewed about 2 s |

## Spare items (not saved by the video, safe for retakes or B-roll)

| Item | Expected |
|---|---|
| PLAT-33513 Interview scheduling assistant | One question: "Does a person make the final decision after reviewing the AI output?" (Yes / No) |
| PLAT-33514 Engagement analytics from webcam | Possibly prohibited, Article 5, role provider, Annex III 1(c) |
| PLAT-33516 Customer support chatbot (seeded) | TRANSPARENCY, provider, Article 4(1) and 50(1), no question |
| PLAT-33519 empty description | "This work item has nothing to check yet" with **Check again** |
| PLAT-33520 Catalan text | "This text may not be in English" notice and the role question |
| PLAT-33521 login button colour | "No AI system described" with **Check anyway** |
| Page 4096001 Customer support assistant | TRANSPARENCY, provider, Article 50(1) |
| Page 4161537 Loan pre-approval scoring (saved) | HIGH-RISK, Annex III 5(b), provider, 20 duties (12 shown) |
| Page 4030487 Meeting notes summariser | Role question; then MINIMAL |

## If something is missing

- Confluence pages: `node scripts/seed-confluence-demo.mjs --site one-atlas-swun.atlassian.net --space ENGS --send` (idempotent by title).
- Teamwork Graph epic, story and comment: `node scripts/seed-twg-demo.mjs` (see `forge/TEAMWORK_GRAPH.md`).
- A Teamwork Graph finding published during a take stays until you ask the agent to withdraw it; the reset script does not touch findings or Rovo chats.
- Backend texts and expected results for every case: `node e2e/check-backend.mjs https://actpath-forge-api.vercel.app` (all 11 match on 14 Dec).
