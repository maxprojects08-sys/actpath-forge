# Judge simulation on a brand-new site

What a judge meets when they install ActPath from the shared link on a site that has never seen it. Run this once on
a fresh site before Submit, with a stopwatch. One Forge account can keep only one demo site, and provisioning a new
one switches off the current one (one-atlas-swun). So run it on a site of another Atlassian account, or on a free
Jira + Confluence Cloud site.

Before you start, run `node forge/scripts/judge-dry-run.mjs`. It checks that the link answers, the backend is up and
every doc link resolves. It needs no login.

## Pass criteria

- **Time to first value is under 2 minutes.** The clock runs from opening the install link to a High-risk verdict on
  screen, including Atlassian's consent screens. Target 90 seconds.
- No step needs the CLI, an admin console or a second account, except these, each documented where the judge reads it:
  - the Teamwork Graph connector (org admin, once);
  - the workflow validator (Jira admin, optional);
  - the "Independent reviewer" switch (single-account sites).
- Every error a judge can hit says what to do next. None shows a raw code or a stack trace.

## Steps (stopwatch)

| # | Do | Must happen | Target |
| --- | --- | --- | --- |
| 1 | In a private window, open the installation link from the root README, pick the fresh site and approve | Consent lists Jira, Confluence and Teamwork Graph scopes and the egress to actpath-forge-api.vercel.app. One install covers both products | 20 s |
| 2 | Jira > Apps | "AI Act register" is listed. It opens on **Start here**, not on an error | 10 s |
| 3 | **Start here**, pick any project. Use a team-managed project at least once | Eight work items are created (epic "Hiring assistant", its story, a support chatbot and five more, see [SAMPLE.md](../docs/SAMPLE.md)) with links. Running it again creates no duplicates | 15 s |
| 4 | Open the story, **Apps** > **EU AI Act check** | The first open may show Atlassian's **Allow access** prompt: allow it. Then **High-risk**, Annex III 4(a) and the Graph-checked tag. The **Linked work** tab names the epic. A cold backend answers within 25 s, a warm one within 10 s | 30 s |
| | **Time to first value** | Stop the clock here | **≤ 90 s** |
| 5 | **Ask Rovo** next to the verdict (it opens the ActPath agent with a question already written), then "Is the AI system in this work item high-risk under the EU AI Act?" | Same verdict, cites Annex III 4(a) and the duties. If Rovo is not on the site, the README says so and the panel still works | 30 s |
| 6 | Panel > **Save to work item** | Label `aiact-high-risk`, a comment, "Saved on this work item" under the verdict. The **Review** tab says "Decision log verified" | 10 s |
| 7 | Edit the story's description (change a word), wait 15 s, reload | "Edited since saved" warning with the re-check of the new text. A case or punctuation change alone shows nothing | 30 s |
| 8 | Panel > **Review** > **Mark reviewed** | On a single-account site: "You reported this work item…" with the pointer to Jira settings > Apps > **ActPath settings** > Independent reviewer. After switching it off: "Self-review" and **Reviewed** | 40 s |
| 9 | Still on the story, panel > **Plan the duties as sub-tasks** > Create. Then try the same on the epic | On the story: one sub-task per duty, due on its start date, and a second run adds nothing. On the epic: one child work item per duty, because Jira does not support sub-tasks directly under an epic, and a second run adds nothing | 20 s |
| 10 | Register > **Export evidence (CSV)** > Download, then `node forge/scripts/verify-evidence.mjs <file>` | The CSV opens in Excel with no formula warnings, and the verifier prints OK with exit code 0 | 30 s |
| 11 | Confluence: create a page with the CV-ranking text from the README, open the byline item | Verdict in the byline. **Save to page**, then CQL `actpathRisk = "HIGH-RISK"` finds it within a minute | 40 s |
| 12 | Tricky inputs on a new work item: an empty description; "Update the office printer drivers"; "We do not use AI. The script exports payroll to CSV."; a German text "KI-System bewertet Prüfungen von Studierenden und vergibt automatisch Noten." | Empty state; "does not seem to describe an AI system" with **Check anyway**; the "Check what this text says the AI really does" warning; High-risk 3(b) with the "may not be in English" banner | 60 s |

## What to record

| Field | Value |
| --- | --- |
| Date, site, account | |
| Forge production version (`forge version details -e production`) | |
| Time to first value (step 4) | |
| Allow-access prompt shown? Seconds lost | |
| Cold or warm backend at step 4 (seconds to verdict) | |
| Any step over target, and why | |
| Any error text a judge could not act on | |

Report anything off to the maintainers, with the step number and a screenshot.

## Known limits a judge may meet (already in the README)

- **Teamwork Graph publish** needs an org admin to connect the "ActPath EU AI Act findings" connector once. Without it,
  the panel explains this and the verdict still works.
- **The review gate** needs the validator added to a transition by a Jira admin ([REVIEW_GATE.md](../docs/REVIEW_GATE.md)).
  By default a HIGH-RISK item needs both a review and a compliance plan with its near-term duties done or waived.
- **On a slow site**, a Teamwork Graph source can time out (4 s per try, one retry, 8 s in all). ActPath then reads the
  epic from Jira. If that fails too, the story comes out as Minimal risk, and **Check again** fixes it.
