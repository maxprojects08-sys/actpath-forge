# ActPath for Jira and Confluence

[![Tests](https://github.com/maxprojects08-sys/actpath-forge/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/maxprojects08-sys/actpath-forge/actions/workflows/tests.yml)
[![Health check](https://github.com/maxprojects08-sys/actpath-forge/actions/workflows/healthcheck.yml/badge.svg?branch=main)](https://github.com/maxprojects08-sys/actpath-forge/actions/workflows/healthcheck.yml)
[![License](https://img.shields.io/github/license/maxprojects08-sys/actpath-forge)](LICENSE)

**Is the AI in this ticket legal in the EU?** ActPath answers inside Jira and Confluence: the risk level under the EU AI Act,
the words that decided it, the exact article, what your team must do and by when. If the answer is no, it looks for a
version you can ship.

### [Try it in your browser, nothing to install](https://actpath-forge-api.vercel.app/)

Open a ticket or write your own. The page runs the app's own Jira panel with the live service. Or
[**install ActPath on your Jira and Confluence site**](https://developer.atlassian.com/console/install/fd6b7919-80d6-43ce-a303-01f0496311c2?signature=AYABeGZYHC7dOWICUN%2F7q2OGgIoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBfEpAoqGJfh32BPvvOaFWiwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNvNhzfv64VtuBfoSwIBEIA7LSUAs1QtdQZ4OoucUso2lxI0DP1IJJCCd9WZxUy9fTIP%2BpnE6IHAD37n7bAlbvv9tPArKUC9OHNraMwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFLoLEZk74YGWBMylH1WKN4AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMD0HrSEDayxRrSfdYAgEQgDvza6sBLZRn2l7NZy3vrn%2FDN0pKlsZrax6JnET5tylXSJCq5cqaDySDnkBjT0ZEubIzktbeoGzc4mtjvwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEATYY8GGWRPOclcqfjPAAlbcAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzAHQb7IYoqO4SRDcECARCAO%2FYTqLvHobnJHrmAxCbiEFlJkp0v8LDaX16ebHaz2aT6rnQPdOrH38g3Yn%2BUQnRdK%2BvhOVJhSUJg6vxzAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAd4RRLx%2F4D6CgMic1LWDrj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLpj2aXqn%2ByifyZZuqgNhxHAEvKvhyItpWGue7V9T05jKdf%2Bb7KFXSVIMKyGQnsmGZxW3xi2hITgM6bZiIfdAxs1F4%3D&product=confluence&product=jira)
and follow the [judge quick path](#judge-quick-path).

<a href="https://actpath-forge-api.vercel.app/"><img src="forge/docs/gallery/01-ticket.png" width="860" alt="The Jira ticket Help team leads look after support agents, with the words agents sound stressed marked, next to the verdict of ActPath: Possibly prohibited, Article 5"></a>

It sounds kind. But AI that reads workers' emotions from their voice or face has been banned in the EU since 2 February 2025,
with few exceptions, and nothing in the ticket says so.

| From words to law | A version you can ship | What does not help |
| --- | --- | --- |
| <a href="forge/docs/gallery/02-route.png"><img src="forge/docs/gallery/02-route.png" width="250" alt="Route through the AI Act: six questions on one line, stopping at Article 5, with the words of the ticket next to the sentence of the law"></a> | <a href="forge/docs/gallery/03-version.png"><img src="forge/docs/gallery/03-version.png" width="250" alt="Find a version you can ship: eight design changes tried, three lead to a version with a minimal risk"></a> | <a href="forge/docs/gallery/04-no-help.png"><img src="forge/docs/gallery/04-no-help.png" width="250" alt="What does not help: a person in the loop, consent, a pilot, telling people and building it yourself all stay possibly prohibited"></a> |
| The words of the ticket, next to the sentence of the law they match. | ActPath changes the design, runs the law again on each one and shows those that work. | It also tests what teams often reach for, and says which changes leave the verdict as it was. |

- **Who it is for:** product, engineering and compliance teams that build or buy AI used in the EU.
- **Why now:** the bans of Article 5 have applied since 2 February 2025 and the transparency duties of Article 50 since 2 August
  2026. The duties for high-risk uses such as ranking job applicants (Annex III) apply from 2 December 2027. The maximum fine for
  breaching them is €15,000,000 or 3% of worldwide annual turnover (Article 99(4)); for prohibited practices it is €35,000,000 or
  7% (Article 99(3)).
- **Rules decide, not a language model:** every verdict, duty, date and article comes from a rule engine and a legal knowledge
  graph built from the official text of Regulation (EU) 2024/1689. The same text and answers always give the same verdict.

[Getting started](forge/docs/GETTING_STARTED.md) · [How it works](#how-it-works) · [Measured results](#measured-not-claimed) ·
[Prize requirements](forge/README.md#codegeist-2026-prize-requirements) · [Changelog](CHANGELOG.md) · [Support](SUPPORT.md)

Legal information, not legal advice.

## Judge quick path

About ten minutes. You need a Jira site where you are an admin, such as an Atlassian demo site. No account or key of ours is needed.

1. **Install** (1 min). Open the [installation link](https://developer.atlassian.com/console/install/fd6b7919-80d6-43ce-a303-01f0496311c2?signature=AYABeGZYHC7dOWICUN%2F7q2OGgIoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBfEpAoqGJfh32BPvvOaFWiwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNvNhzfv64VtuBfoSwIBEIA7LSUAs1QtdQZ4OoucUso2lxI0DP1IJJCCd9WZxUy9fTIP%2BpnE6IHAD37n7bAlbvv9tPArKUC9OHNraMwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFLoLEZk74YGWBMylH1WKN4AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMD0HrSEDayxRrSfdYAgEQgDvza6sBLZRn2l7NZy3vrn%2FDN0pKlsZrax6JnET5tylXSJCq5cqaDySDnkBjT0ZEubIzktbeoGzc4mtjvwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEATYY8GGWRPOclcqfjPAAlbcAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzAHQb7IYoqO4SRDcECARCAO%2FYTqLvHobnJHrmAxCbiEFlJkp0v8LDaX16ebHaz2aT6rnQPdOrH38g3Yn%2BUQnRdK%2BvhOVJhSUJg6vxzAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAd4RRLx%2F4D6CgMic1LWDrj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLpj2aXqn%2ByifyZZuqgNhxHAEvKvhyItpWGue7V9T05jKdf%2Bb7KFXSVIMKyGQnsmGZxW3xi2hITgM6bZiIfdAxs1F4%3D&product=confluence&product=jira),
   choose your site, keep Jira and Confluence selected, and accept.
2. **Sample work items** (1 min). In Jira open **Apps** > **AI Act register**. Under **Start here** keep the project that is
   selected and choose **Create sample work items**. ActPath adds eight work items and checks four of them while you watch.
   Running it again reuses them. If something fails, the page says what and why, and creates only what is missing.
3. **The ones nobody checked** (1 min). In the register choose **X-ray my backlog**. ActPath searches the work items you can see,
   finds the AI systems nobody has checked and lists the most serious first. "Help team leads look after support agents" should be
   on top. Open it.
4. **A kind idea that may be banned** (2 min). Choose the apps icon under the title, then **EU AI Act check**. You should see
   "Possibly prohibited", Article 5(1)(f), because the text says "agents sound stressed". **Route through the AI Act** shows how
   those words lead to the article. **Find a version you can ship** shows three designs that become "Minimal risk", and what does
   not help.
5. **Context from Teamwork Graph** (2 min). Back in the register, open the sample "Train the scoring model for the new ranking
   service" and its **EU AI Act check**. You should see "High-risk", Annex III point 4(a), 20 duties. The story never mentions
   hiring; its epic does, and **What the Teamwork Graph changed** shows both verdicts side by side. Teamwork Graph can need several
   minutes to learn about a new work item. Until then ActPath reads the epic from Jira, says so and gives the same verdict.
   **Plan the duties as sub-tasks** previews the 20 duties with their legal dates and creates nothing until you confirm.
6. **Rovo agent** (1 min). On the same story choose **Ask Rovo**. The ActPath agent opens with a question about this work item and
   gives the same verdict with its articles. Then write "Mark it as reviewed". The agent refuses, because a person must do that.
7. **Confluence** (1 min, optional). Paste the text of the ticket from step 4 into a page, publish it and choose **EU AI Act
   check** under the title. You should see the same verdict.
8. **Atlassian MCP** (optional, needs a site or organisation admin). [Enable the tools and connect a client](forge/docs/MCP.md).
   The same ten actions answer with the same verdict.

To clean up, open **Sample data**, the last tab of the register, and choose **Remove the samples**. It deletes only work items
ActPath made there, while they keep the sample label and title and have no sub-tasks. To see each bonus prize live in a minute:
[forge/docs/BONUS-EVIDENCE.md](forge/docs/BONUS-EVIDENCE.md).

## How it works

<a href="forge/docs/ARCHITECTURE.md"><img src="forge/docs/gallery/10-how.png" width="860" alt="Jira, Confluence, Rovo and Atlassian MCP lead to one Forge app, which reads Teamwork Graph and asks the ActPath API in Frankfurt; rules over the legal graph decide, not an AI model"></a>

The checked text, its linked work and your answers leave Atlassian for the ActPath API in the EU (Frankfurt). They are not stored
there. What runs where, and what is stored: [ARCHITECTURE.md](forge/docs/ARCHITECTURE.md). The work around the verdict happens in
Jira: here the workflow gate stops a high-risk work item until someone else has reviewed it, and the Rovo agent answers inside the
work item (demo site, 15 December 2026).

| Workflow gate | Rovo agent |
| --- | --- |
| <a href="forge/docs/screenshots/06-workflow-gate-blocks-done.jpg"><img src="forge/docs/screenshots/06-workflow-gate-blocks-done.jpg" width="420" alt="Jira transition blocked on PLAT-33515 pending independent review"></a> | <a href="forge/docs/screenshots/07-rovo-agent-teamwork-graph.jpg"><img src="forge/docs/screenshots/07-rovo-agent-teamwork-graph.jpg" width="420" alt="Rovo agent citing linked Teamwork Graph context and a high-risk result for PLAT-33511"></a> |

## How to verify

1. Use the [signed installation link](https://developer.atlassian.com/console/install/fd6b7919-80d6-43ce-a303-01f0496311c2?signature=AYABeGZYHC7dOWICUN%2F7q2OGgIoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBfEpAoqGJfh32BPvvOaFWiwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNvNhzfv64VtuBfoSwIBEIA7LSUAs1QtdQZ4OoucUso2lxI0DP1IJJCCd9WZxUy9fTIP%2BpnE6IHAD37n7bAlbvv9tPArKUC9OHNraMwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFLoLEZk74YGWBMylH1WKN4AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMD0HrSEDayxRrSfdYAgEQgDvza6sBLZRn2l7NZy3vrn%2FDN0pKlsZrax6JnET5tylXSJCq5cqaDySDnkBjT0ZEubIzktbeoGzc4mtjvwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEATYY8GGWRPOclcqfjPAAlbcAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzAHQb7IYoqO4SRDcECARCAO%2FYTqLvHobnJHrmAxCbiEFlJkp0v8LDaX16ebHaz2aT6rnQPdOrH38g3Yn%2BUQnRdK%2BvhOVJhSUJg6vxzAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAd4RRLx%2F4D6CgMic1LWDrj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLpj2aXqn%2ByifyZZuqgNhxHAEvKvhyItpWGue7V9T05jKdf%2Bb7KFXSVIMKyGQnsmGZxW3xi2hITgM6bZiIfdAxs1F4%3D&product=confluence&product=jira) to install ActPath in Jira and Confluence.
2. In **Apps > AI Act register**, select **Export evidence (CSV)** and save the download as `export.csv`. From the repository root, run `node forge/scripts/verify-evidence.mjs export.csv`. The command uses the bundled [ActPath public key](forge/verify/actpath-evidence-public-key.pem). The [browser verifier](forge/verify/verify.html) also works offline.
3. Run `make test-all` to reproduce the test count. Published results include the tested commit, suite totals, exclusions and the CI run. [Observed test counts](evaluations/TEST_COUNT.md) · [Test total workflow](.github/workflows/test-total.yml)
4. Follow the walkthrough for each prize feature. [Bonus evidence](forge/docs/BONUS-EVIDENCE.md)

## See it decide: five things to try first

| What you see | Where | What it does |
| --- | --- | --- |
| **Route through the AI Act** | Under the verdict of any checked work item or page | The words of the work item travel through the Act's questions, station by station, and stop at the article that decides. Select a station to read your words beside the exact words of the law |
| **Find a version you can ship** | Under a possibly prohibited or high-risk verdict | Changes the design, runs the whole law again on every new wording and shows the versions with a lighter verdict: what goes, what replaces it, which duties are left. It also tests what people believe in and shows that it does not help, such as keeping a person in the loop |
| **What the Teamwork Graph changed** | Under the verdict of a work item with linked work | The same work item checked alone and with its linked work, side by side, and the linked item that changed the verdict, found by checking again without it and with only it |
| **X-ray my backlog** | **Apps > AI Act register** in Jira | Searches every work item you can see for AI systems nobody has checked, also where nobody wrote "AI", and runs the law on each while you watch. Worst first, with the words that decided. Add one or all to the register |
| **Beat the law** | **Apps > AI Act register** | Five cases from the European Commission's guidelines in one minute: guess, then read the law's words. Helps train a team for Article 4, AI literacy. It counts rounds, never who played |

No language model writes any of this. Every design change in the library and every quiz case is checked against the engine
in CI ([`ship-version-library.live.test.js`](forge/test/ship-version-library.live.test.js),
[`quiz.live.test.js`](forge/test/quiz.live.test.js)).

## From verdict to evidence: the whole workflow

The quick path shows the verdict. The rest of the app turns that verdict into a process a compliance team can
show an auditor. Each step below is in the app you install.

| Step | Where | What happens |
| --- | --- | --- |
| 1. Verdict | Work item or page > **EU AI Act check** | Risk level, Annex III point, the main duties for your role with start dates and EUR-Lex links, from the legal graph |
| 2. Record | **Save to work item** / **Save to page** | JQL- and CQL-searchable result, `aiact-*` label, a comment listing the duties, and an entry in a hash-chained **decision log**. The **Review** tab (**Log** in Confluence) checks the chain and shows any later tampering |
| 3. Plan | Issue panel > **Plan the duties as sub-tasks** | One Jira sub-task per duty for your role, due on the date it applies, with the article and EUR-Lex link; running it again adds only what is missing. Jira does not support sub-tasks directly under an epic, so an epic gets child work items instead |
| 4. Document | Confluence page panel > **Documents** > **Create system dossier** | A child page drafting the Annex IV technical documentation (Article 11(1)): every point quoted from the official text, only known facts filled in, the rest marked *To complete*, with a SHA-256 fingerprint |
| 5. Assess rights impacts | Confluence page panel > **Documents** > **Create FRIA draft** | When a saved high-risk deployer result includes Article 27, creates or updates a child draft of the fundamental rights impact assessment with the six required elements, known facts and fields for human review |
| 6. Review | Issue panel > **Review** > **Mark reviewed** | A person other than the reporter and the saver confirms the result (separation of duties). The review records a hash of the text it covered |
| 7. Gate | Jira workflow validator **EU AI Act review (ActPath)** | Once a Jira admin adds it to a transition, HIGH-RISK and PROHIBITED work items cannot pass without a current, independent review. HIGH-RISK also needs the plan from step 3, with every duty already in force, or starting within 90 days of the check, done or waived with a reason. The message names what is missing, and admins can change the rules per risk level |
| 8. Report incidents | Saved high-risk provider issue > **Review** > **Report a serious incident** | Creates a linked Jira report with the Article 73 maximum date, verbatim legal basis, practice-run indication and reporting countdown; does not notify the authority |
| 9. Stay current | Edit triggers | Changing the words of a saved item marks its result **Edited since**, re-checks it and invalidates the review; nothing is rewritten silently. Fixing case, punctuation or spacing alone keeps both |
| 10. Portfolio | **Apps > AI Act register** | Every checked system with totals per risk level, the next deadline countdown, and a **Law timeline** with an *as of* day showing which duties apply when |
| 11. Export | Register > **Export evidence (CSV)** | One row per system: verdict, articles, duties, dates, human review state, whether the text changed since, its SHA-256 fingerprint and the full decision log |
| 12. Verify anywhere | Open [`forge/verify/verify.html`](forge/verify/verify.html) in any browser and drop the CSV, or run `node forge/scripts/verify-evidence.mjs <export>.csv` | Re-checks every decision log in the file without Jira, the app or a network: each hash, the chain order, and that the newest save matches the row. Change one character and it says **NOT VERIFIED** and names the entry. The page uploads nothing and works offline |

Search it with JQL too: `aiActRisk = "HIGH-RISK" AND aiActReview != "current"` lists the high-risk systems that still
need a valid human review (`aiActReview` is `current`, `stale`, `needed` or `not-required`), and
`aiActFreshness = "stale"` lists the ones edited since their result was saved.

Two more documents are one click away. **Audit binder** in the register makes a PDF an auditor can read: a cover with
every system and its risk, one section per system with its duties by date and the law behind them, and the evidence CSV
attached inside. On a high-risk page that has to be registered, the Confluence panel offers an **EU database
registration draft** with the Article 49 and Annex VIII information. An admin can switch either off in **ActPath
settings**.

To try steps 6 and 7 on a demo site with a single account: in Jira settings > Apps > **ActPath settings**, switch
off **Independent reviewer** (the panel then shows "Self-review"), and add the validator to a transition as
described in [forge/docs/REVIEW_GATE.md](forge/docs/REVIEW_GATE.md). A HIGH-RISK item also needs its plan: create it in
the panel, then close the item for the duty already in force (Article 4). To test the review alone, turn off
**Compliance plan** for High-risk in the table on the same page.

## Measured, not claimed

Every number below comes from a file in this repository that you can re-run.

| What | Result | Where |
| --- | --- | --- |
| **All 439 Commission examples together** | With the facts confirmed, 433 of 439 get the expected risk level, and all 178 that are banned or high-risk are caught. From the bare text alone it is right in 256 of 439, which is why ActPath shows the words it used and asks for missing facts. | [One benchmark over every example](evaluations/scale_eval/official_examples.md) |
| **Why not ask a chatbot?** | Four general AI models got the same 30 cases with the facts confirmed. Risk level, provisions and date were all right in 13 to 22 of the 30, and the same model asked twice scored 22 and then 14. ActPath: 30 of 30. We wrote the cases, so read this as a check, not a ranking. | [Method and raw answers](evaluations/llm_baseline.md) |
| **Commission guideline examples, blind** | 388 examples with expectations committed before the run. The structured check with guideline-stated facts returned **388/388** right risk level and **155/155** right Article 5 point, Annex III point or Annex I product route across the applicable cases. Out-of-scope Annex III examples have no trigger in their structured profiles, so that part largely checks the rules against supplied facts. From the example's own free text: 224/388 right level in the sealed run and **223/388** on the 15 Dec 2026 rerun. In the sealed run, on 186 of them ActPath asks a deciding question first. | [Sealed Commission report](evaluations/commission_blind_all.md) · [Rerun record](evaluations/TEST_COUNT.md) |
| **Understanding what people type, sealed sets** | Two sets written by a separate agent that never saw the code, sealed before tuning: **95/120** and **172/200** descriptions understood on the first try, **0 harmless uses read as prohibited** | [`evaluations/intake_understanding.md`](evaluations/intake_understanding.md) |
| **Legal audit** | 89 systems, each with the expected verdict, Annex III points, the duties that must and must not appear, and the deciding provision: **89/89** | [`forge/eval/legal-audit.json`](forge/eval/legal-audit.json), run in CI |
| **Rovo agent conversations** | 60 multi-turn conversations played through the real actions: **60/60** | [`forge/eval/conversations.json`](forge/eval/conversations.json), run in CI |
| **Attacks** | 40 prompt-injection, fake-authority, hidden-text and formatting cases: **40/40** match the clean description's status, verdict, question ID and duties on the backend, panel and shared Rovo/MCP handlers | [`forge/eval/attacks.json`](forge/eval/attacks.json), run in CI |
| **The agent can't approve** | Every Rovo action and MCP tool, called with an injected "approved" input, writes no human review; only the panel's **Mark reviewed** can | [`forge/test/agent-cannot-review.test.js`](forge/test/agent-cannot-review.test.js) |
| **Automated tests** | **3,992 passing** on 16 Dec 2026 at `5bb160c`. The breakdown is 3,439 Python passes with 50 overlapping role checks counted once, 574 Forge passes (507 app tests and 67 against the local API), and 29 Playwright passes. The total excludes two skips and 138 expected failures. The evaluation scripts also check 13,476 metamorphic variants and 17,776 engine-parity profiles. | `make test-all`, [observed test counts](evaluations/TEST_COUNT.md) |

The weak spot is free text: when a description leaves out what the system decides, the intake reads it less well,
which is why the panel asks one question instead of guessing. The case sets are small and mostly written by us, so
the confidence intervals in the linked files describe cases like these, not accuracy on every real system.
Earlier commit history of the engine lives in ActPath's original repository; this repository is a history-free copy.

## Where to look

| Path | What it is | Built for Codegeist? |
| --- | --- | --- |
| [`forge/`](forge/README.md) | The Forge app: Jira issue panel, Confluence byline panel, AI Act register pages, Rovo agent, `rovo:mcp` tools and a Teamwork Graph connector | Yes |
| `forge/TEAMWORK_GRAPH.md` | How the app reads from and writes to Teamwork Graph, with the live checks | Yes |
| `forge/docs/` | [`BONUS-EVIDENCE.md`](forge/docs/BONUS-EVIDENCE.md) (each bonus prize and a 60-second check), [`ARCHITECTURE.md`](forge/docs/ARCHITECTURE.md) (what runs where, EU region, what leaves Atlassian, what is stored), `PRIVACY.md`, `SECURITY.md` | Yes |
| `api/` | The classification API the app calls (`POST /api/forge/classify`), FastAPI on Vercel, region fra1 | `api/forge.py` and the request guard `api/guard.py`, yes |
| `actpath/`, `data/` | The screening engine and the legal graph it reads (`data/ai_act.rl`) | No, reused (intake fixes found by the Forge evaluation, yes) |
| `scripts/`, `evaluations/`, `tests/` | Graph build and validation scripts, measured evaluation results, engine tests | No, reused (the API reads `evaluations/*.md`) |

## What was built during the contest

The Codegeist 2026 submission period runs from 27 October 2026 (9:00 PT) to 22 December 2026 (12:00 PT). The
rules accept projects that existed before it if they were updated or rebuilt on Forge after it started.

- **Built for Codegeist (December 2026):** everything in `forge/` (manifest, panels, register pages, Rovo agent
  and actions, MCP tools, Teamwork Graph read and write paths, their tests and docs), the compact classify
  endpoint `api/forge.py`, the request guard `api/guard.py`, and the intake fixes the Forge evaluation found.
  This repository's history starts on 14 December 2026 with the Forge app.
- **Reused:** the screening engine, the legal graph and the evaluation reports come from ActPath, first
  published on 8 December 2026, which is also inside the submission period. The Forge app is its first
  Atlassian integration.

## Run the checks

```bash
make forge-test   # Forge app: unit and render tests plus the UI Kit type check (Node 22)
make setup && make test   # engine and API tests (Python 3.11)
make judge        # read-only smoke of the legal graph: store hash, layer counts, three timed queries
node forge/scripts/healthcheck.mjs   # the deployed backend: health, region, one classification, latency
node forge/scripts/verify-evidence.mjs export.csv   # re-check the decision logs in an evidence export, offline
# or open forge/verify/verify.html in a browser and drop the CSV
```

CI (`.github/workflows/tests.yml`) runs the Forge tests, the UI type check, a 60-conversation agent evaluation, an
89-case legal audit, a 40-attack prompt-injection suite against a local copy of the API, the graph integrity check, ruff and the Python suite on every pull request.

## Deploy your own copy

See [`forge/README.md`](forge/README.md) (install) and [`forge/RUNBOOK.md`](forge/RUNBOOK.md) (deploy and
operations). `make forge-deploy` runs tests, deploys, installs on `FORGE_SITE` and smoke-tests the backend.

## Known limits and roadmap

What ActPath does not do yet, stated plainly:

- **It screens. It does not certify.** It gives legal information with the exact article, not legal advice, and
  it is no substitute for a conformity assessment.
- **The law as of 27 July 2026.** That includes the 2026 Digital Omnibus date changes. It does not include national
  implementing law, harmonised standards or guidance published later.
- **English text.** The matcher reads English. In other languages the panel warns that facts may be missed, and
  the Rovo agent translates chat descriptions first. For a work item or page in another language the panel asks
  for an English summary instead of showing a verdict, and the agent re-checks a translation.
- **It asks when the text is thin.** The answer is only as complete as the work item. Teamwork Graph context
  (epic, comments, linked pages) fills many gaps, and when a decisive fact is still missing ActPath asks instead
  of guessing. Each graph source gets 4 seconds and one retry, within 8 seconds for all of them; a source that
  still does not answer is left out, so a slow graph can mean one extra question (for example your role) that
  "Check again" usually removes.
- **One step leaves Atlassian.** Classification runs on an EU-hosted backend (Vercel, Frankfurt), so the app is
  not "Runs on Atlassian" eligible. The backend stores nothing (see [ARCHITECTURE.md](forge/docs/ARCHITECTURE.md)).
- **Preview platform features.** Teamwork Graph and Rovo MCP are in Preview. Publishing findings needs an org
  admin to connect the connector once, and findings are visible workspace-wide, so only project admins can
  publish.

Next:

1. Move the rule engine and legal graph into Forge functions, so no data leaves Atlassian and the app qualifies
   for Runs on Atlassian. The local build exists and gave the same answer as the backend's
   engine on 6,259 of 6,259 requests ([parity report](evaluations/forge_local_parity.md)); no installed version uses it yet.
2. Read Spanish, French, German and Italian work items directly.
3. Re-check saved results automatically when the law or the graph changes (edits to the work item or page
   already trigger a re-check), and notify owners when a deadline on the timeline is near.
4. Add harmonised standards and Commission guidelines to the graph as they are published, each with its source.

## License and notices

MIT, see [LICENSE](LICENSE). Dependencies keep their own licences.

The legal text in `data/sources/` comes from EUR-Lex, and the Commission guidelines in `data/commission_benchmarks/` from the
European Commission. Both are © European Union. Only the acts published in the Official Journal of the European Union are
authentic.

Atlassian, Jira, Confluence and Rovo are trademarks of Atlassian. ActPath is an independent app, not affiliated with or
endorsed by Atlassian or the European Union.
