# Changelog

What changed for people who use ActPath, newest first. Every change is a merged pull request:
[full list](https://github.com/maxprojects08-sys/actpath-forge/pulls?q=is%3Apr+is%3Amerged).

## 22 December 2026

**New in the panel**

- **Route through the AI Act** draws the words of the ticket through the Act's questions to the article that decides (#176).
- **Find a version you can ship** changes the design, checks every change against the law and shows the ones that help and the
  ones that do not (#176).
- **What the Teamwork Graph changed** compares the verdict of a work item alone and with its linked work (#176).
- The panel starts with the verdict, the key facts and one row of actions. Save, plan, review and decision log are cards that
  show their result in place (#177).

**New in the AI Act register**

- **X-ray my backlog** finds AI systems that nobody has checked. **Beat the law** is a quiz with five real cases (#176).
- Five figures, one risk bar and one table for Jira and Confluence (#177).
- **Audit binder (PDF)** is a designed document with a cover, one section per system and the evidence CSV attached. The binder
  and the EU database registration drafts are on until an admin switches them off (#180).
- **How accurate is it?** shows the larger test: 433 of 439 with the facts confirmed, 259 of 439 from the bare text (#192, #210).
- The X-ray, the quiz, the version finder and the route have a clearer design (#191, #193).
- **X-ray my backlog** also finds AI named by its product ("Rovo agent that screens job applicants", "Bot that interviews job
  candidates") and a company's own general-purpose model (#203).

**Reads what people really write**

- More short everyday sentences reach the rule they fall under, in English, German, French, Spanish, Catalan and Italian (#173,
  #213, #218).
- A title of a few words gets a question when the use is not clear, instead of a silent "Minimal risk" (#216).
- Everyday words with a second meaning raise fewer alarms: stress cracks in metal, story points, a film about surgery (#208, #216,
  #219).
- When a text plainly describes a crime, such as hacking, a scam or secretly watching people, the answer is "No green light" with
  the reason (#215, #223).
- Tiredness is a physical state and no emotion, as Recital 18 says (#224).

**New elsewhere**

- A [demo page](https://actpath-forge-api.vercel.app/) with nothing to install (#174). Write your own ticket, and a new screen gives
  the answer and the reason. It also runs the app's own Jira panel, the quiz and an X-ray of an example backlog (#217, #221).
- ActPath has a settings page in Confluence too (#179).
- The service computes a check in about a tenth of the time, with the same answers (#190).
- The sample work items open with the EU AI Act check already on them. Before, Jira hid it until somebody added it with the
  apps icon (#200).

**Fixed**

- Cars, machines, trains, ships and aircraft count as high-risk but follow the law of their own sector (Article 2(2) and
  Annex I, Section B). The app no longer shows them AI Act dates, a maximum fine or an incident report, and the workflow gate
  no longer waits for a plan that has nothing in it (#202).
- The Rovo agent and MCP clients can no longer replace a result that the gate holds with a lower one while the text is the
  same (#189).
- A check that takes too long ends with a message before Forge stops it, and the system dossier lists every duty (#189).
- The register shows results saved a moment ago, and sub-tasks made a moment ago are not offered a second time (#189).
- When the Teamwork Graph does not know a new work item yet, ActPath reads its epic, links and comments from Jira and says so
  (#178).
- The workflow gate counts only reviews that the app recorded, and it holds when the saved result was changed outside ActPath
  (#172).
- Whoever saves a result through Rovo or MCP can no longer review it, and an unknown Annex III point is refused instead of
  read as none (#172).
- Saved comments never quote linked work, because not everyone who can open the item may see that work (#175).

## 18 to 21 December 2026

- Long or unusual Jira text is read more reliably, and the panel says when a text was cut (#151).
- The engine can be built to run inside Forge, and CI compares its answers with the backend (#163). No installed version uses
  it.

## 16 December 2026

- Guided tour and eight sample work items with a safe way to remove them (#138, #140).
- Review rules per risk level, with a second reviewer and a compliance plan that must be done (#129, #131).
- Report of a serious incident with the Article 73 dates (#134).
- EU database registration drafts in Confluence (#142) and the first audit binder PDF (#143).
- Rovo answers quote the exact legal text (#145).

## 15 December 2026

- Fundamental rights impact assessment (FRIA) drafts for Article 27 in Confluence (#115).
- The setup check in ActPath settings (#116).
- Evidence exports can be signed, and anyone can verify them with the public key (#87, #95, #102).
- Check the result on another date (#101), and see dates that moved in a compliance plan (#104).
- ISO/IEC 42001 and GDPR references next to each duty (#109).

## 14 December 2026

- First version: the panels in Jira and Confluence, the AI Act register, saved results you can find with JQL and CQL, the Rovo
  agent, the MCP tools and the Teamwork Graph.
- Human review with separation of duties and the workflow gate (#48), the decision log (#50) and a new check after each
  edit (#49).
- Compliance plan as Jira sub-tasks (#56), the Annex IV system dossier (#54), the evidence CSV (#51) and the law timeline (#53).
- The Article 6(3) guide (#64) and the Article 99 fines (#80).
